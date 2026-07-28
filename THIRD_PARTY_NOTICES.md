# Third-party notices

OpenG2 Companion is distributed under GPL-3.0-only because its optional
firmware-flashing implementation is derived from GPL-3.0 code.

## ffs-os

This project began from [`yonif8/ffs-os`](https://github.com/yonif8/ffs-os),
revision `29ca26ba32714f8be128648b104d59d2ab62fc22`, distributed under the MIT
license in that repository. The baseline supplied the clean-room CoreBluetooth
driver, EvenHub display implementation, and phone/HUD shell.

> The MIT License (MIT)
>
> Copyright (c) 2015-present 650 Industries, Inc. (aka Expo)
>
> Permission is hereby granted, free of charge, to any person obtaining a copy
> of this software and associated documentation files (the "Software"), to deal
> in the Software without restriction, including without limitation the rights
> to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
> copies of the Software, and to permit persons to whom the Software is furnished
> to do so, subject to the following conditions:
>
> The above copyright notice and this permission notice shall be included in all
> copies or substantial portions of the Software.
>
> THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
> IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
> FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
> AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
> LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
> OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
> SOFTWARE.

## g2flash

The EVENOTA parser, OTA framing, MRAM bounds guard, and flashing state machine
in `G2Flash.swift` and `G2Central.swift` are derived from
[`jimrandomh/g2flash`](https://github.com/jimrandomh/g2flash), revision
`6d5c58598e047ca5980065a9ee7570ce2d172ca7`, licensed GPL-3.0.

## MentraOS

G2 service identifiers, protobuf field numbers, microphone control, and
interoperability behavior were cross-checked against
[`Mentra-Community/MentraOS`](https://github.com/Mentra-Community/MentraOS),
revision `6ff49e51ca6e47e58b94cb6d3432775e5410dac4`, licensed MIT.

> MIT License
>
> Copyright (c) 2026 Mentra Labs, Inc.
>
> Permission is hereby granted, free of charge, to any person obtaining a copy
> of this software and associated documentation files (the "Software"), to deal
> in the Software without restriction, including without limitation the rights
> to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
> copies of the Software, and to permit persons to whom the Software is furnished
> to do so, subject to the following conditions:
>
> The above copyright notice and this permission notice shall be included in all
> copies or substantial portions of the Software.
>
> THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
> IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
> FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
> AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
> LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
> OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
> SOFTWARE.

## Google LC3

`modules/ffs-ble/ios/ThirdParty/LC3` contains Google's LC3 codec implementation,
copyright Google LLC and licensed Apache-2.0. The vendored files were taken
from the official
[`even-realities/EvenDemoApp`](https://github.com/even-realities/EvenDemoApp)
iOS source at revision `3899aac2b39ce969582cf6eb96ecb36be3e0e9e6`. Their
Apache-2.0 text is included in that directory. `G2LC3Decoder` is an original,
minimal Objective-C wrapper.

## Expo and React Native

Expo, React Native, and JavaScript dependencies remain under their respective
upstream licenses. See their package metadata in `node_modules` after install.

Even Realities, Even G1, and Even G2 are names or trademarks of their respective
owner. This project is independent and is not endorsed by Even Realities.
