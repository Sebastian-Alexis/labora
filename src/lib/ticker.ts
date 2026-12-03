// Runs in a Web Worker: browsers throttle page timers in background tabs to as
// little as once a minute, which would delay the end-of-sprint chime.
setInterval(() => postMessage(0), 250);
