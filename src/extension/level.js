'use strict';
// From the model's five numbers (drawing, sexual drawing, neutral, porn, revealing) to a yes or no.
// On 708 everyday photos (COCO val2017, half of them people) these are wrong for 1, 3 and 15 in 100.
const LEVELS = { light: (e) => e > 0.8, normal: (e, s) => e > 0.55 || (e > 0.25 && e + s > 0.85), strict: (e, s) => e > 0.35 || e + s > 0.6 };
const bad = (p, level) => (LEVELS[level] || LEVELS.normal)(p[1] + p[3], p[4]);
if (typeof module !== 'undefined') module.exports = { bad, LEVELS };
