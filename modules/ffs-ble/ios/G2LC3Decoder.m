// Copyright 2026 OpenG2 Companion contributors
// SPDX-License-Identifier: MIT

#import "G2LC3Decoder.h"
#import "ThirdParty/LC3/lc3.h"
#include <stdlib.h>

@implementation G2LC3Decoder {
  lc3_decoder_t _decoder;
  void *_decoderMemory;
  int16_t *_pcmFrame;
  NSUInteger _samplesPerFrame;
}

static const int kG2FrameDurationUs = 10000;
static const int kG2SampleRate = 16000;

- (instancetype)init {
  self = [super init];
  if (self) {
    const unsigned decoderSize = lc3_decoder_size(kG2FrameDurationUs, kG2SampleRate);
    _samplesPerFrame = lc3_frame_samples(kG2FrameDurationUs, kG2SampleRate);
    _decoderMemory = calloc(1, decoderSize);
    _pcmFrame = calloc(_samplesPerFrame, sizeof(int16_t));
    if (_decoderMemory != NULL && _pcmFrame != NULL) {
      _decoder =
          lc3_setup_decoder(kG2FrameDurationUs, kG2SampleRate, 0, _decoderMemory);
    }
  }
  return self;
}

- (nullable NSData *)decodeFrames:(NSData *)encoded frameSize:(NSInteger)frameSize {
  if (_decoder == NULL || encoded.length == 0 || frameSize <= 0 ||
      encoded.length % (NSUInteger)frameSize != 0) {
    return nil;
  }

  NSMutableData *pcm = [NSMutableData dataWithCapacity:
      (encoded.length / (NSUInteger)frameSize) * _samplesPerFrame * sizeof(int16_t)];
  const uint8_t *bytes = encoded.bytes;
  for (NSUInteger offset = 0; offset < encoded.length; offset += (NSUInteger)frameSize) {
    const int result = lc3_decode(
        _decoder, bytes + offset, (int)frameSize, LC3_PCM_FORMAT_S16, _pcmFrame, 1);
    if (result < 0) {
      return nil;
    }
    [pcm appendBytes:_pcmFrame length:_samplesPerFrame * sizeof(int16_t)];
  }
  return pcm;
}

- (void)reset {
  if (_decoderMemory != NULL) {
    _decoder =
        lc3_setup_decoder(kG2FrameDurationUs, kG2SampleRate, 0, _decoderMemory);
  }
}

- (void)dealloc {
  free(_decoderMemory);
  free(_pcmFrame);
}

@end
