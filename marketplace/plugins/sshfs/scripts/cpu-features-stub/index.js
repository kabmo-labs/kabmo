// The real module is a native addon ssh2 uses to pick a faster AES path. Its
// absence is supported upstream (ssh2 falls back), and a bundle cannot carry a
// `.node` file for every platform — so this stub answers the shape ssh2 calls.
module.exports = function cpuFeatures() {
  return {};
};
