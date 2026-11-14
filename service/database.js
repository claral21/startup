const { MongoClient } = require('mongodb');
const config = require('./dbConfig.json');

const url = `mongodb+srv://${config.userName}:${config.password}@${config.hostname}`;
const client = new MongoClient(url);
const db = client.db('startup');
const userCollection = db.collection('user');
const soundsCollection = db.collection('sounds');

// This will asynchronously test the connection and exit the process if it fails
(async function testConnection() {
  try {
    await db.command({ ping: 1 });
    console.log(`Connect to database`);
  } catch (ex) {
    console.log(`Unable to connect to database with ${url} because ${ex.message}`);
    process.exit(1);
  }
})();

function getUser(username) {
  return userCollection.findOne({ username: username });
}

function getUserByToken(token) {
  return userCollection.findOne({ token: token });
}

async function addUser(user) {
  await userCollection.insertOne(user);
}

async function updateUser(user) {
  await userCollection.updateOne({ username: user.username }, { $set: user });
}

async function updateUserRemoveAuth(user) {
  await userCollection.updateOne({ username: user.username }, { $unset: { token: 1 } });
}

async function addSound(sound) {
  return soundCollection.insertOne(sound);
}

function getUserSounds(newSoundname, soundfile, currentuser) {
  let found = false;
  //   key: "Clara",
  //   value: [{soundname: "Ducky" soundpath: "/ducky.m4a"}, {soundname: "Rattle" soundpath: "/rattle.m4a"}]
  //   }
  // for the current user's sounds, if the sound name is found, don't add
  const query = { user: { currentuser } };
  const currentsoundlist = soundsCollection.find(query).toArray();
  for (const soundobject of currentsoundlist) {
    if (newSoundname == soundobject.soundname) {
        found = true
        // res.status(409).send({ msg: 'Name Already Used' });
        return currentsoundlist, false;
    }
  }
  if (!found) {
    const newsound = {user: currentuser, soundname: newSoundname, soundpath: soundfile };
    // const updatedsoundlist = [...currentsoundlist, newsound]; 
    // soundsmap.set(currentuser, updatedsoundlist)
    soundsCollection.insertOne(newsound);
    const newsoundlist = soundsCollection.find(query).toArray();
    return newsoundlist, true;
  }
}

module.exports = {
  getUser,
  getUserByToken,
  addUser,
  updateUser,
  updateUserRemoveAuth,
  addSound,
  getUserSounds,
};
