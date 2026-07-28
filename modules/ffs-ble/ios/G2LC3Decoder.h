// Copyright 2026 OpenG2 Companion contributors
// SPDX-License-Identifier: MIT

#import <Foundation/Foundation.h>

NS_ASSUME_NONNULL_BEGIN

/// Small Objective-C wrapper around Google's Apache-2.0 LC3 implementation.
/// The G2 stream is fixed at 16 kHz, mono, 10 ms, and 40 encoded bytes/frame.
@interface G2LC3Decoder : NSObject

- (nullable NSData *)decodeFrames:(NSData *)encoded frameSize:(NSInteger)frameSize;
- (void)reset;

@end

NS_ASSUME_NONNULL_END
