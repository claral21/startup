const SoundEvent = {
  System: 'system',
  Save: 'soundSave',
};

class EventMessage {
  constructor(from, type, value) {
    this.from = from;
    this.type = type;
    this.value = value;
  }
}

class SoundEventNotifier {
  events = [];
  handlers = [];
  retryDelay = 1000;   // how long to wait (in milliseconds) before trying to reconnect

  constructor() {
    this.connect();
  }

  connect() {
    let port = window.location.port;
    const protocol = window.location.protocol === 'http:' ? 'ws' : 'wss';
    this.socket = new WebSocket(`${protocol}://${window.location.hostname}:${port}/ws`);
    this.socket.onopen = (event) => {
      this.retryDelay = 1000;   // connected, so reset the wait time
      this.receiveEvent(new EventMessage('Startup', SoundEvent.System, { msg: 'connected' }));
    };
    this.socket.onclose = (event) => {
      this.receiveEvent(new EventMessage('Startup', SoundEvent.System, { msg: 'disconnected' }));
      setTimeout(() => this.connect(), this.retryDelay);        // try again shortly
      this.retryDelay = Math.min(this.retryDelay * 2, 10000);   // wait longer each time, up to 10 seconds
    };
    this.socket.onmessage = async (msg) => {
      try {
        const event = JSON.parse(await msg.data.text());
        this.receiveEvent(event);
      } catch (error) {
        console.error('Could not read websocket message:', error);
      }
    };
  }

  broadcastEvent(from, type, value) {
    const event = new EventMessage(from, type, value);
    if (this.socket.readyState === WebSocket.OPEN) {   // skip quietly if the connection isn't ready
      this.socket.send(JSON.stringify(event));
    }
  }

  addHandler(handler) {
    this.handlers.push(handler);
  }

  removeHandler(handler) {
    this.handlers = this.handlers.filter((h) => h !== handler);
  }

  receiveEvent(event) {
    this.events.push(event);

    this.handlers.forEach((handler) => {   // only hand the NEW event to the handlers
      handler(event);
    });
  }
}

const SoundNotifier = new SoundEventNotifier();
export { SoundEvent, SoundNotifier };