# Metronome

A mobile-first, installable practice metronome. Set the tempo, choose a meter, and tap the numbered pads to program accents. Use named presets to save setups for different exercises or pieces.

- Enter 20–300 BPM directly, use the slider and step buttons, or tap in time.
- Set each written beat to normal, medium, strong, or silent. Choose subdivisions and switch between dotted-quarter and eighth-note tempo pulses in compound meters.
- With two subdivisions per written beat, use Swing to give the pair an adjustable long–short feel.
- Choose a click sound, dial in volume, and add a count-in or tempo trainer.
- Use the gap trainer to alternate audible and silent bars and check whether your timing holds when the click returns.
- Switch Rhythm to **Drums** to program a repeating bar with kick, snare, closed and open hi-hats, and two toms. Choose how many steps fit in each written beat, start from a starter beat or a blank grid, and save your pattern as a preset.
- Switch browser tabs or apps while playback continues where supported. Choose **Mix with other audio** in Audio to practice alongside a backing track on devices that support mixing. If the browser interrupts playback, press **Start** again.
- Use system media controls to pause, resume, or stop playback on supported browsers and devices.

On a keyboard, use **Space** for Start/Stop when a control is out of focus. Press **Tab** to reach the tap-tempo button and other controls.

## Develop and test

Use Node 26 and npm from the repository root.

```sh
npm ci
npm run dev
node --test
```

Open the local URL printed by Vite. Audio needs a browser with AudioWorklet support and a secure context. Localhost qualifies for development.

## Build, preview, and install

```sh
npm run build
npm run preview
```

Deploy the contents of `dist/` to an HTTPS static host at the site root or a subpath. On supported browsers, use **Install app** or **Add to Home Screen**. After the first online load completes, the app and its audio engine are available offline. Settings and presets stay in the current browser. New builds take effect after existing app windows close.

See the [specification](docs/spec.md) and [roadmap](docs/roadmap.md) for the behavior and verification checklist.
