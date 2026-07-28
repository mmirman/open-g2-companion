import { registerRootComponent } from 'expo';

// OpenG2 Companion entry.
// Our own stack end-to-end: useFfsBluetooth → connection supervisor → screenOwner
// → hud (FfsBle.showText), NO @mentra. The old ffs-ble test harness (FfsBleTestApp)
// stays in the repo for isolated driver bring-up, but the app now boots the real OS.
import App from './src/os/App';

// registerRootComponent calls AppRegistry.registerComponent('main', () => App).
// This project requires its custom CoreBluetooth native module, so use a
// prebuilt development/Release app; it cannot run inside the generic Expo Go app.
registerRootComponent(App);
