'use strict';
const c = require('crypto');
const hash = (text) => { const salt = c.randomBytes(16); return `${salt.toString('hex')}:${c.scryptSync(text, salt, 32).toString('hex')}`; };
const check = (text, stored) => {
  if (!stored || typeof text !== 'string') return false;
  const [salt, h] = stored.split(':');
  return c.timingSafeEqual(c.scryptSync(text, Buffer.from(salt, 'hex'), 32), Buffer.from(h, 'hex'));
};
const recoveryCode = () => c.randomBytes(6).toString('hex').toUpperCase().match(/.{4}/g).join('-');
module.exports = { hash, check, recoveryCode };
