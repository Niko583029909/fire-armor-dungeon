'use strict';
// Compact amounts used in Chinese labels and the low-resolution damage overlay.
const formatAmount = n => n >= 1e8 ? (n/1e8).toFixed(2)+'亿' : n >= 1e4 ? (n/1e4).toFixed(2)+'万' : String(Math.round(n));
const shortAmount = n => n >= 1e8 ? (n/1e8).toFixed(1)+'亿' : n >= 1e4 ? (n/1e4).toFixed(1)+'万' : String(Math.round(n));
