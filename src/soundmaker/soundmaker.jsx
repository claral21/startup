import React from 'react';
import { MessageDialog } from '../messageDialog';
import '../app.css';
import { SoundEvent, SoundNotifier } from './soundNotifier';

export function Soundmaker({user}) {
  const [msg, setMsg] = React.useState('...listening'); // I will use this later for websocket
  const [displayError, setDisplayError] = React.useState(null);
  const [userqueue, setUserqueue] = React.useState([]); // table rows { id, name, sound }: loaded from the database, then updated live
  const [playing, setPlaying] = React.useState(false);
  const [tempo, setTempo] = React.useState(60);   // beats per minute, default 60
  const [soundnameInput, setsoundnameInput] = React.useState(""); // the text in the sound name box
  const [currentsound, setcurrentSound] = React.useState("/Snap.m4a");
  const [soundName, setSoundName] = React.useState('');
  const [savedSounds, setSavedSounds] = React.useState([]); // list of { soundname, soundpath } from the database
  const [recording, setRecording] = React.useState(false);     // true while the microphone is recording
  const [recordedBlob, setRecordedBlob] = React.useState(null); // the audio file of a new recording (null if the current sound isn't a new recording)
  const sounds = [ // Placeholder for getting the sounds from storage because audio files are big
      { soundname: 'Snap', soundpath: '/Snap.m4a' },
      { soundname: 'Simon4', soundpath: '/button-bottom-left.mp3' },
      { soundname: 'Simon1', soundpath: '/button-bottom-right.mp3' },
      { soundname: 'Simon2', soundpath: '/button-top-right.mp3' },
      { soundname: 'Simon3', soundpath: '/button-top-left.mp3' },
      { soundname: 'Error', soundpath: '/error.mp3' },
      { soundname: 'Bottle', soundpath: '/bottle.m4a' },
      { soundname: 'Boom', soundpath: '/boom.m4a' },
      { soundname: 'Scrape', soundpath: '/scrape.m4a' },
      { soundname: 'Swish', soundpath: '/swish.m4a' },
      { soundname: 'Thud', soundpath: '/thud.m4a' },
      { soundname: 'Whack', soundpath: '/whack.m4a' },
      { soundname: 'Ducky', soundpath: '/ducky.m4a' },
      { soundname: 'Bam', soundpath: '/bam.m4a' },
      { soundname: 'Rattle', soundpath: '/rattle.m4a' },
    ];

  React.useEffect(() => {
    SoundNotifier.addHandler(handleSoundEvent);

    return () => {
      SoundNotifier.removeHandler(handleSoundEvent);
    };
  }, []);   // register the handler once, when the page opens

  function handleSoundEvent(event) {
    // another user saved a sound: add them and their sound name to the table
    // (your own saves are added directly in saveSound, so events from yourself are skipped)
    if (event.type === SoundEvent.Save && event.from !== user) {
      updatesoundtable(event.from, event.value);
    } else if (event.type === SoundEvent.System && event.value?.msg === 'connected') {
      loadRecentSounds();   // (re)connected: catch up on anything missed while offline
    }
  }

  async function loadRecentSounds() { // the latest saves from all users come from the database
    try {
      const response = await fetch('/api/sounds/recent');
      if (response.ok) {
        setUserqueue(await response.json());
      }
    } catch (error) {
      console.error('Could not load recent sounds:', error);
    }
  }

  React.useEffect(() => { // starts the table with the latest saves instead of an empty list
    loadRecentSounds();
  }, []);

  React.useEffect(() => { // makes the saved sounds list start where it left off
  async function loadSounds() {
    try {
      const response = await fetch('/api/sounds');
      if (response.ok) {
        setSavedSounds(await response.json());
      }
    } catch (error) {
      console.error('Could not load saved sounds:', error);
    }
  }
    loadSounds();
  }, []);
  async function saveSound() {
  if (!soundnameInput) return; // ignore an empty name
  try {
    let response;
    if (recordedBlob) {
      // a new recording: send the audio file itself, with the name in the URL
      response = await fetch(`/api/sounds/upload?soundname=${encodeURIComponent(soundnameInput)}`, {
        method: 'POST',
        headers: { 'content-type': recordedBlob.type },
        body: recordedBlob,
      });
    } else {
      // a sound that already has a path: just save the name and path
      response = await fetch('/api/sounds', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ soundname: soundnameInput, soundpath: currentsound }),
      });
    }
    if (response.ok) {
      setSavedSounds(await response.json());
      updatesoundtable(user, soundnameInput);                                // show your own save in the table
      SoundNotifier.broadcastEvent(user, SoundEvent.Save, soundnameInput);   // tell everyone else about it
      setsoundnameInput('');
      setDisplayError(null);
    } else {
      const body = await response.json();
      setDisplayError(`⚠ Error: ${body.msg}`);
    }
  } catch (error) {
    setDisplayError('⚠ Error: could not reach the server');
  }
}

  async function recordSound() { // records from the microphone for 1 second
    if (recording) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      const chunks = [];

      recorder.ondataavailable = (e) => chunks.push(e.data);
      recorder.onstop = () => {
        stream.getTracks().forEach((track) => track.stop());   // turns the microphone off
        const blob = new Blob(chunks, { type: recorder.mimeType });
        setRecordedBlob(blob);
        setcurrentSound(URL.createObjectURL(blob));   // a temporary local url the metronome can play
        setSoundName('');
        setRecording(false);
      };

      recorder.start();
      setRecording(true);
      setTimeout(() => recorder.stop(), 1000);   // 1 second maximum
    } catch (error) {
      setDisplayError('⚠ Error: could not use the microphone');
    }
  }

// const fakeUsers = ['Eich', 'Pat', 'Robin', 'Taylor'];
// const fakeSounds = ['Chickens', 'Thud', 'Whack', 'Scrape'];

// const pickRandom = (list) => list[Math.floor(Math.random() * list.length)];

//   React.useEffect(() => {
//     const notifications = setInterval(() => {
//       updatesoundtable(pickRandom(fakeUsers), pickRandom(fakeSounds));
//     }, 5000);

//     return () => clearInterval(notifications);
//   }, []);


  function updatesoundtable(name, sound) {
  setUserqueue((old) =>
    [...old, { id: Date.now() + Math.random(), name, sound }].slice(-3)
  );
  }

  function generateSound() { // this doesn't save the sound anymore
    const pick = sounds[Math.floor(Math.random() * sounds.length)];
    setcurrentSound(pick.soundpath);
    setRecordedBlob(null);   // no longer a new recording
    setSoundName(pick.soundname);
    setsoundnameInput(pick.soundname);
  }

  function chooseSound(e) {
  const match = savedSounds.find((s) => s.soundname === e.target.value);
  if (match) {
    setSoundName(match.soundname);
    setcurrentSound(match.soundpath);
    setRecordedBlob(null);   // no longer a new recording
  }
}

  // THIS IS MY 3rd PARTY API WOOO (now called through my own backend)
  async function getNameSuggestion() {
    try {
      const response = await fetch('/api/genre');
      if (!response.ok) throw new Error(`Status ${response.status}`);
      const data = await response.json();
      setsoundnameInput(data.genre);   // fills the name box with the suggestion
    } catch (error) {
      setsoundnameInput(user);         // fall back to the username
      console.error('Could not load a name suggestion:', error);
    }
  }

  React.useEffect(() => {
  if (!playing || !tempo) return;

  const bpm = Math.min(150, Math.max(10, tempo));   // keep between 10 and 150 so no more scary errors lol
  const id = setInterval(() => {
    new Audio(currentsound).play();
  }, 60000 / bpm);  // milliseconds between beats (1000 is one second, or 60bpm)

  return () => clearInterval(id);   // cleanup: stop the timer
  }, [playing, tempo, currentsound]);

  // seconds per beat, used to time the metronome animation (same 10-150 limit as the sound timer)
  const beatSeconds = 60 / Math.min(150, Math.max(10, tempo || 60));

  return (
    <main className="soundmaker_body">
      <h3 className="custom_font">
        Hello {user}! Begin by recording your own sound or selecting a random one!
      </h3>
        <aside className="custom_font">
             <table id="soundstable">
                <thead>
        <tr>
            <th>Latest </th>
            <th> MEtronome Makers</th>
        </tr>
        </thead>
        <tbody id="liveupdatetable">{userqueue.map((row) => (
        <tr key={row.id}>
          <td>{row.name}</td>
          <td>Made {row.sound}</td>
        </tr>
        ))}
        </tbody>
      </table>
        </aside>
      <div id="button_metronome_align">
      <form id="soundmaker_buttons">
            <div>
                <audio controls src={currentsound}>Filler Audio</audio>
            </div>
            <div>
                <button type="button" onClick={recordSound} disabled={recording}>
                  {recording ? 'Recording...' : 'Record'}
                </button>
            </div>
            <div>
                <label htmlFor="number">Tempo: </label>
                </div>
                <div id="tempobuttons">
                <input type="number" name="vNumber" id="number" min="10" max="150" step="5" value={tempo} onChange = {(e) => setTempo(Number(e.target.value))}/>  
            <button type="button" onClick={() => setPlaying(!playing)}>
              {playing ? 'Stop' : 'Start'}
            </button>
            </div>
            <button type="button" onClick={generateSound}>Generate Random Sound</button>
            
            <div>
            <label htmlFor="text">Name/Rename current sound: </label>
            <input  type="text"
              id="text"
              name="vText"
              placeholder="Sound Name"
              value={soundnameInput}
              onChange={(e) => setsoundnameInput(e.target.value)}/>
              <div id="namebuttons">
            <button type="button" id="genreBtn" onClick={getNameSuggestion}>Name Suggestion</button>
            <p id="genreText"></p>
            <button type="button" onClick={saveSound}>Save</button>
            </div>
            </div>
            <label htmlFor="select">Saved Sounds: </label>
            <select id="select" name="vSelect" value={soundName} onChange={chooseSound}>
            {savedSounds.map((s) => (
            <option key={s.soundname} value={s.soundname}>{s.soundname}</option>
            ))}
          </select>      
        </form>
        <div id="metronome_container2">
        <div className="metronome_wrapper">
          <img src="/metronome_3_transparent.png" alt="MetronomeIMG" width="300"/>
          <div
            key={`${beatSeconds}-${currentsound}`}  /* restarts the swing whenever the sound timer restarts, so they stay in step */
            className={`metronome_hand ${playing && tempo ? 'swinging' : ''}`}
            style={{ animationDuration: `${beatSeconds}s` }}
          />
        </div>
        </div>
        </div>
        <MessageDialog message={displayError} onHide={() => setDisplayError(null)} />
    </main>
  );
}