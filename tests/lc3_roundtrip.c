// SPDX-License-Identifier: GPL-3.0-only

#include "lc3.h"

#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>

int main(void) {
  const int duration_us = 10000;
  const int sample_rate = 16000;
  const int samples = lc3_frame_samples(duration_us, sample_rate);
  if (samples != 160) {
    fprintf(stderr, "unexpected sample count: %d\n", samples);
    return 1;
  }

  void *encoder_memory = calloc(1, lc3_encoder_size(duration_us, sample_rate));
  void *decoder_memory = calloc(1, lc3_decoder_size(duration_us, sample_rate));
  int16_t input[160];
  int16_t output[160] = {0};
  uint8_t encoded[40] = {0};
  if (encoder_memory == NULL || decoder_memory == NULL) return 2;

  lc3_encoder_t encoder =
      lc3_setup_encoder(duration_us, sample_rate, 0, encoder_memory);
  lc3_decoder_t decoder =
      lc3_setup_decoder(duration_us, sample_rate, 0, decoder_memory);
  if (encoder == NULL || decoder == NULL) return 3;

  for (int i = 0; i < samples; i++) {
    input[i] = (int16_t)(((i % 40) - 20) * 900);
  }
  if (lc3_encode(
          encoder, LC3_PCM_FORMAT_S16, input, 1, sizeof(encoded), encoded) != 0) {
    return 4;
  }
  if (lc3_decode(
          decoder, encoded, sizeof(encoded), LC3_PCM_FORMAT_S16, output, 1) < 0) {
    return 5;
  }

  int64_t energy = 0;
  for (int i = 0; i < samples; i++) {
    energy += (int64_t)output[i] * output[i];
  }
  free(encoder_memory);
  free(decoder_memory);
  if (energy == 0) {
    fprintf(stderr, "decoded frame was silent\n");
    return 6;
  }

  printf("LC3 16 kHz / 10 ms / 40-byte roundtrip passed\n");
  return 0;
}
