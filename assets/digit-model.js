"use strict";

// Each block mirrors Conv2d(3×3), ReLU, MaxPool2d(2) in train-digit-demo.py.
// The channel, row and column order matches PyTorch's flattened tensors.
function digitBlock(input, size, weights, biases) {
  const channels = input.length / (size * size);
  const side = Math.floor((size - 2) / 2);
  const output = new Float32Array(biases.length * side * side);
  for (let filter = 0; filter < biases.length; filter++) {
    for (let y = 0; y < 2 * side; y++) {
      for (let x = 0; x < 2 * side; x++) {
        let value = biases[filter];
        let kernel = filter * channels * 9;
        for (let channel = 0; channel < channels; channel++) {
          let start = (channel * size + y) * size + x;
          for (let row = 0; row < 3; row++) {
            for (let col = 0; col < 3; col++) {
              value += weights[kernel++] * input[start + col];
            }
            start += size;
          }
        }
        // Taking the maximum against zero folds the ReLU into pooling.
        const index = (filter * side + Math.floor(y / 2)) * side + Math.floor(x / 2);
        output[index] = Math.max(output[index], value);
      }
    }
  }
  return output;
}

function classifyDigit(input) {
  const { conv1Weights, conv1Bias, conv2Weights, conv2Bias, outputWeights, outputBias } = digitWeights;
  const maps = digitBlock(input, 28, conv1Weights, conv1Bias);
  const features = digitBlock(maps, 13, conv2Weights, conv2Bias);
  const logits = outputBias.map((bias, digit) => {
    let value = bias;
    for (let i = 0; i < features.length; i++) {
      value += outputWeights[digit * features.length + i] * features[i];
    }
    return value;
  });
  const maximum = Math.max(...logits);
  const exponents = logits.map(value => Math.exp(value - maximum));
  const total = exponents.reduce((sum, value) => sum + value, 0);
  return { maps, prediction: logits.indexOf(maximum), scores: exponents.map(value => value / total) };
}
