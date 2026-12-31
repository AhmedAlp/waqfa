'use strict';
// Turns 'is another program making sound right now?', asked once a second, into 'is something being played?'.
// A single ping is not enough, and the short silence between two sentences or songs does not end it.
const FOR = 2, QUIET = 15000; // looks in a row with sound; silence that ends it
class Listen {
  constructor() { this.row = 0; this.last = 0; this.on = false; }
  hear(now, sound) {
    if (sound) { this.last = now; if (++this.row >= FOR) this.on = true; }
    else { this.row = 0; if (this.on && now - this.last >= QUIET) this.on = false; }
    return this.on;
  }
}
module.exports = { Listen };
