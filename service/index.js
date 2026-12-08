const cookieParser = require('cookie-parser');
const bcrypt = require('bcryptjs');
const express = require('express');
const uuid = require('uuid');
const app = express();
const DB = require('./database.js');
const Storage = require('./storage.js');
const { peerProxy } = require('./peerProxy.js');

const authCookieName = 'token';

// The service port. In production the front-end code is statically hosted by the service on the same port.
const port = process.argv.length > 2 ? process.argv[2] : 4000;

// JSON body parsing using built-in middleware
app.use(express.json());

// Use the cookie parser middleware for tracking authentication tokens
app.use(cookieParser());

// Serve up the front-end static content hosting
app.use(express.static('public'));

// Router for service endpoints
var apiRouter = express.Router();
app.use(`/api`, apiRouter);

// CreateAuth a new user
apiRouter.post('/auth/create', async (req, res) => {
  if (await findUser('username', req.body.username)) {
    res.status(409).send({ msg: 'Existing user' });
  } else {
    const user = await createUser(req.body.username, req.body.password);

    setAuthCookie(res, user.token);
    res.send({ username: user.username });
  }
});

// GetAuth login an existing user
apiRouter.post('/auth/login', async (req, res) => {
  const user = await findUser('username', req.body.username);
  if (user) {
    if (await bcrypt.compare(req.body.password, user.password)) {
      user.token = uuid.v4();
      await DB.updateUser(user);
      setAuthCookie(res, user.token);
      res.send({ username: user.username });
      return;
    }
  }
  res.status(401).send({ msg: 'Unauthorized' });
});

// DeleteAuth logout a user
apiRouter.delete('/auth/logout', async (req, res) => {
  const user = await findUser('token', req.cookies[authCookieName]);
  if (user) {
    await DB.updateUserRemoveAuth(user);
  }
  res.clearCookie(authCookieName);
  res.status(204).end();
});

// Middleware to verify that the user is authorized to call an endpoint
const verifyAuth = async (req, res, next) => {
  const user = await findUser('token', req.cookies[authCookieName]);
  if (user) {
    req.user = user;   // handlers can now use req.user
    next();
  } else {
    res.status(401).send({ msg: 'Unauthorized' });
  }
};

// GetSounds // This is done I think
apiRouter.get('/sounds', verifyAuth, async (req, res) => {
  const currentuser = req.user.username;
  const sounds = await DB.getOnlyUserSounds(currentuser);
  res.send(sounds);
});

// GetRecentSounds: the latest saves from all users, oldest first, for the "MEtronome Makers" table
apiRouter.get('/sounds/recent', verifyAuth, async (_req, res) => {
  try {
    const recent = await DB.getRecentSounds(3);
    // only send what the table needs (no file paths)
    res.send(recent.reverse().map((s) => ({ id: s._id.toString(), name: s.user, sound: s.soundname })));
  } catch (error) {
    res.status(500).send({ msg: 'Could not load recent sounds' });
  }
});

// SubmitSounds // NOT DONE EITHER
apiRouter.post('/sounds', verifyAuth, async (req, res) => {
  const { soundname, soundpath } = req.body;
  const { sounds, added } = await updateSounds(soundname, soundpath, req.user.username);
  if (!added) {
    res.status(409).send({ msg: 'Name Already Used' });
    return;
  }
//   res.send(soundsmap.get(req.user.username));
    res.send(sounds);
});

// UploadSound: saves a recorded audio file to the S3 bucket and its name/path to the database
// express.raw lets this one endpoint receive the audio bytes (capped at 1 MB)
apiRouter.post('/sounds/upload', verifyAuth, express.raw({ type: 'audio/*', limit: '1mb' }), async (req, res) => {
  const soundname = req.query.soundname;
  if (!soundname || !Buffer.isBuffer(req.body) || req.body.length === 0) {
    res.status(400).send({ msg: 'Missing sound name or recording' });
    return;
  }

  try {
    const username = req.user.username;
    const existing = await DB.getOnlyUserSounds(username);
    if (existing.some((s) => s.soundname === soundname)) {
      res.status(409).send({ msg: 'Name Already Used' });
      return;
    }

    const fileId = uuid.v4();   // random file name, so two users can't overwrite each other
    await Storage.uploadFile(fileId, req.body, req.get('content-type'));
    await DB.addSound({ user: username, soundname: soundname, soundpath: `/api/audio/${fileId}` });

    res.send(await DB.getOnlyUserSounds(username));
  } catch (error) {
    res.status(500).send({ msg: 'Could not save the sound' });
  }
});

// GetAudio: sends a sound file from the private bucket to a logged-in user
apiRouter.get('/audio/:fileId', verifyAuth, async (req, res) => {
  const { fileId } = req.params;
  if (!/^[0-9a-f-]{36}$/.test(fileId)) {   // only accept the random ids we create
    res.status(400).send({ msg: 'Bad file name' });
    return;
  }

  try {
    const { bytes, contentType } = await Storage.getFile(fileId);
    res.set('Content-Type', contentType);
    res.set('Cache-Control', 'private, max-age=31536000, immutable');   // the file never changes, so the browser can keep it
    res.send(Buffer.from(bytes));
  } catch (error) {
    res.status(404).send({ msg: 'Sound not found' });
  }
});

// Default error handler
app.use(function (err, req, res, next) {
  res.status(500).send({ type: err.name, message: err.message });
});

// Return the application's default page if the path is unknown
app.use((_req, res) => {
  res.sendFile('index.html', { root: 'public' });
});

// updateScores considers a new score for inclusion in the high scores.
async function updateSounds(newSoundname, soundfile, currentuser) {
    return await DB.getUserSounds(newSoundname, soundfile, currentuser);
}

async function createUser(username, password) {
  const passwordHash = await bcrypt.hash(password, 10);

  const user = {
    username: username,
    password: passwordHash,
    token: uuid.v4(),
  };
  await DB.addUser(user);

  return user;
}

async function findUser(field, value) {
  if (!value) return null;

  if (field === 'token') {
    return DB.getUserByToken(value);
  }
  return DB.getUser(value);
}

// setAuthCookie in the HTTP response
function setAuthCookie(res, authToken) {
  res.cookie(authCookieName, authToken, {
    maxAge: 1000 * 60 * 60 * 24 * 365,
    secure: true,
    httpOnly: true,
    sameSite: 'strict',
  });
}

// GetGenre: gets a name suggestion from the Genrenator API
apiRouter.get('/genre', verifyAuth, async (_req, res) => {
  try {
    const response = await fetch('https://binaryjazz.us/wp-json/genrenator/v1/genre/');
    if (!response.ok) {
      res.status(502).send({ msg: 'Name service unavailable' });
      return;
    }
    const genre = await response.json();
    res.send({ genre: genre });
  } catch (error) {
    res.status(502).send({ msg: 'Name service unavailable' });
  }
});

const httpService = app.listen(port, () => {
  console.log(`Listening on port ${port}`);
});

peerProxy(httpService);