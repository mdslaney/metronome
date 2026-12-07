# Metronome specification

## Tempo and rhythm

- Start with 120 BPM, 4/4, one click per written beat, and a strong downbeat. Tempo accepts whole numbers from 20 to 300 through direct entry, a slider, and one-BPM step buttons.
- Tap tempo starts updating on the second tap and averages up to four recent intervals. A gap longer than 3.5 seconds begins a new tap sequence.
- Support 1–16 written beats per bar with denominators 2, 4, 8, and 16. In 6/8, 9/8, and 12/8, players can set BPM per dotted quarter or per eighth note. Dotted-quarter pulses are the default in these meters. The accent editor always shows each written beat.
- Each beat cycles through normal, medium, strong, and silent. Changing the meter or choosing Reset accents generates a strong downbeat, medium accents at subsequent compound group starts, and normal accents elsewhere.
- Add two, three, or four evenly spaced clicks per written beat. Off-beat clicks are quieter. A silent accent removes the written beat's click while its subdivisions and beat indicator continue.
- With two clicks per written beat, Swing controls the first interval's share of the beat from 50% (straight) to 75%. Changes take effect at the next written beat. Save the ratio with the setup and named presets.
- While playing, tempo, tempo pulse, accent, and sound changes apply at the next written beat. Meter and subdivision changes apply at the next bar. A signature change applies its new pattern at that boundary.

## Playback and practice

- Start plays from beat one. Stop ends the session. Generate the click samples and schedule them against the audio sample clock using Web Audio and AudioWorklet.
- Offer Wood, Click, and Beep sounds. Volume defaults to 75% and volume and mute changes apply immediately.
- Background playback priority is the default. Mix with other audio requests a mixable session where available. Mode changes apply on the next Start. App switches, tab switches, screen lock, and simultaneous audio depend on browser and OS behavior.
- Keep the timing engine running when the page is hidden and suspend beat reports to the interface. On return, display the current beat. A reported audio interruption ends the session and prompts the player to Start again.
- Register supported Media Session play, pause, and stop actions. A system pause freezes the audio clock and preserves the current bar. Play resumes from that position after a pause. Stop ends the session.
- Count-in and trainer settings apply on the next Start and default to off. The count-in plays one or two full bars of written beats with the default accents before the custom pattern begins.
- The trainer increases tempo by 1–20 BPM after each interval of 1–32 full practice bars. It caps increases at the target and continues playing there. At or above the target, the current tempo holds. Manual tempo edits reset the trainer interval from the next full bar. The saved starting tempo stays at the last manually chosen value.
- The gap trainer alternates 1–32 audible bars and 1–32 silent bars after the count-in. It defaults to off with four audible bars and one silent bar configured. During gaps, hide the beat marker and mute every click while keeping the clock and tempo trainer running. Save gap settings with presets and apply them on the next Start.

## Interface and persistence

- Use a single column and a fixed transport on phones and a two-column layout on wider screens. Give touch controls visible focus, clear labels, and a visual beat marker. Space starts and stops playback when a control is out of focus.
- Save the current setup locally and restore it stopped. Named presets in IndexedDB capture tempo, rhythm, sound, and practice settings. Volume, mute, and playback mode are device preferences. Players can save, load, rename, and delete presets. Loading a preset stops playback.
- The app is a static Vite build with native browser controls and ES modules. The production service worker caches the shell and audio worklet after an initial online load. The build supports serving and installing at a site root or a subpath.
