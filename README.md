# Carol & Mina – desktop pets (Windows, macOS & Linux)

Two pixel-art cats that live on your screen: they walk, run, jump, stretch, groom, nap on the
taskbar/Dock edge, chase your cursor, play with a ball and with each other.
They sit in a transparent, click-through, always-on-top overlay, so they never block your work –
the window only becomes clickable while your mouse is directly over a cat.

![Carol and Mina on the desktop](docs/shots/01-hero.jpg)

## Download
Ready-made apps, no Node.js needed — pick your platform:

* **Windows:** [Carol.and.Mina.4.2.0.exe](https://github.com/ionutmariusdutan/carol-and-mina-desktop-cats/releases/download/v4.2.0/Carol.and.Mina.4.2.0.exe) (portable)
* **macOS Apple Silicon:** [Carol.and.Mina-4.2.0-arm64-mac.zip](https://github.com/ionutmariusdutan/carol-and-mina-desktop-cats/releases/download/v4.2.0/Carol.and.Mina-4.2.0-arm64-mac.zip)
* **macOS Intel:** [Carol.and.Mina-4.2.0-mac.zip](https://github.com/ionutmariusdutan/carol-and-mina-desktop-cats/releases/download/v4.2.0/Carol.and.Mina-4.2.0-mac.zip)
* **Linux x64:** [Carol.and.Mina-4.2.0.AppImage](https://github.com/ionutmariusdutan/carol-and-mina-desktop-cats/releases/download/v4.2.0/Carol.and.Mina-4.2.0.AppImage) · [.deb](https://github.com/ionutmariusdutan/carol-and-mina-desktop-cats/releases/download/v4.2.0/carol-and-mina-desktop-pets_4.2.0_amd64.deb)
* **Linux arm64:** [Carol.and.Mina-4.2.0-arm64.AppImage](https://github.com/ionutmariusdutan/carol-and-mina-desktop-cats/releases/download/v4.2.0/Carol.and.Mina-4.2.0-arm64.AppImage) · [.deb](https://github.com/ionutmariusdutan/carol-and-mina-desktop-cats/releases/download/v4.2.0/carol-and-mina-desktop-pets_4.2.0_arm64.deb)

All versions are on the [Releases page](https://github.com/ionutmariusdutan/carol-and-mina-desktop-cats/releases/latest).
Install steps per platform are at the bottom of this README
([Prebuilt apps](#prebuilt-apps-if-you-downloaded-them)).

## Screenshots

![Laser pointer with glowing trail](docs/shots/06-laser.jpg)

![Name + happiness badges](docs/shots/08-badges.jpg)

![Settings: community cats, create your own cat, breed picker](docs/shots/12-settings.jpg)

![Publish your cat on GitHub from Settings](docs/shots/14-publish.jpg)

![Community cats published on GitHub](docs/shots/13-community.jpg)

## What's new in 5.1 (in development — not yet released)

- Move cats between displays: "All displays" mode + drag & drop across monitors, or "Move to Display N" from the care card.
- Settings shortcut in the care card.
- Mobile v5 in development: Android overlay + iOS companion.

## What's new in 5 (mobile, in development)

Mobile: Android overlay app (cats above other apps) and iOS companion (app + widget + Live Activity), reusing the same sprites. See `mobile/` and `ROADMAP-5.md`.

## What's new in 4.2
- **Community cats** — browse cats published by their owners in Settings and add one to your desktop.
- **Breed picker** (Purina breed list) with automatic description and personality traits.
- Consent can be given any time after creation; PR status refreshes in Settings.
- Laser trail, yarn ball, richer hearts, "wheee!", click sparkles, optional name + happiness badges.

## What's new in 4.1
- **Publish your custom cat on GitHub** — only with your explicit consent checkbox.
  Sign in with GitHub in Settings; the app opens a pull request and your cat goes
  public only after approval. You can withdraw it at any time from the app.
- Fixed the wizard sheet upload (Next could stay greyed out) and the Export profile button.

## What's new in 4.0.1

- Fixed downloading the Carol/Mina reference sheets in the Create your own cat wizard (native Save dialog).

## What's new in 4.0

- **Create your own cat** 🐾 — in Settings, a step-by-step wizard with progress: add at least 8 photos of your cat (front + side), copy the ready-made prompt, download the Carol/Mina reference sheet, generate her 32-pose sprite sheet in Google Gemini (Nano Banana), upload it back and the app slices it automatically. Name her, tune her personality traits, and she lives on your desktop. Local by default; public GitHub listing only with your explicit consent. Export her profile as `.json` and import it on another computer.

- **13 new breeds** 🐱 — Chartreux, Devon Rex, Egyptian Mau, Exotic Shorthair, German Rex, Havana Brown, Korat, Kurilean Bobtail, LaPerm, Maine Coon (big!), Manx, Munchkin (small!) and Nebelung, each with her own traits and bio, marked **NEW** in Settings. / **13 rase noi** — marcate **NEW** în Setări.

<p align="center"><img src="docs/shots/05-breeds.jpg" width="1000" alt="Carol, Mina and 6 breeds"></p>

## Community cats
Cats created and published by their owners, with consent, from the app
(Settings → Create your own cat → Publish on GitHub).

<p align="center"><img src="community/test-98g3ji/idle_0.png" width="120" alt="Test"></p>
<p align="center"><b>Test</b> (custom cat) — added by <a href="https://github.com/idutantest">@idutantest</a></p>

## What's new in 3.1.1

Diagnostic log (`app.log`) with per-minute heartbeat and an "Open logs
folder" menu item; the update notice stays fixed for 30 minutes — one cat
announces the new version, the other says where to update.

## What's new in 3.1

- Carol and Mina are labelled by their breed — **Persian** — with Persian details in their bios. Eating and drinking look more realistic: head dipped to the bowl, lapping/chewing bobs, droplets and crumbs, pauses to look around. Treats look like real baked biscuits (fish, star, heart). Right-click a cat to remove her quickly. / Carol și Mina sunt etichetați după rasă — **persane** — cu detalii despre rasă în biografii. Mâncatul și băutul arată mai realist: cap aplecat spre castron, mișcări de lins/mestecat, picături și firimituri, pauze de privit în jur. Deliciile arată ca biscuiți adevărați (pește, stea, inimă). Click dreapta pe o pisică pentru a o scoate rapid.

## What's new in 3.0

![All available cats: Carol, Mina and 6 breeds](docs/shots/05-breeds.jpg)

* **Add cats by breed** — besides Carol and Mina (Persians), you can now add cats from
  **8 breeds**: Russian Blue, Abyssinian, American Shorthair, Birman, Bombay,
  British Longhair, British Shorthair and Burmese — each with her own sprites, bio,
  favourite toy and personality traits (energy, vocality, sociability, size) that
  change how she behaves. Up to 12 cats on your desktop.
* **Settings window** — a proper Settings window (breed gallery with search and
  animated preview, cat management, all options) and a much shorter tray menu.
* **Movable objects** — drag the food bowl, water fountain, cardboard box or
  scratching post anywhere, even onto a higher line; the cats jump up to it.

*Pe scurt, în română: poți adăuga pisici din 8 rase noi (Albastru de Rusia,
Abisiniană, American Shorthair, Birmaneză, Bombay, Britanică cu păr lung,
Britanică cu păr scurt, Burmeză), fiecare cu trăsături proprii de personalitate;
fereastră de Setări cu galerie de rase și meniu mai scurt; castronul, fântâna,
cutia și stâlpul se pot muta oriunde, iar pisicile sar pe linia lor.*

## What's new in 2.0

* **Update check** — the app notices new GitHub releases and offers the download in its menu.
* **Quiet hours** — Night (22:00–08:00) or Work hours (09:00–17:00): the cats sleep, no sounds, no speech bubbles.
* **Cardboard box & scratching post** — new toys in the Play tab; plus a 30-second **treat-catching game** with a score.
* **Accessories** — bow, collar with bell, hat, or holiday-auto (Santa hat in December, witch hat on 31 October).
* **Make them yours** — rename each cat and add your own speech-bubble phrases from the care card's *Me* tab, which also keeps a **daily journal** (zoomies, naps, pets, treats, best game score).
* **More languages** — Español, Français and Deutsch join English and Română.
* **Linux `.deb`** packages (x64 and arm64) alongside the AppImage.

*Pe scurt, în română: verificare de actualizări, ore de liniște, cutie de carton și stâlp de zgâriat, joc cu delicii, accesorii, redenumire + fraze proprii, jurnal zilnic și limbi noi (ES/FR/DE).* Full history in [CHANGELOG.md](CHANGELOG.md).

**Configurable in English and Română** — switch any time from the menu
(*Language / Limbă*): menus, care card, status lines and speech bubbles all follow.

## What you can do with them

* **Just let them live there** — they roam, sprint, jump, stretch, groom and nap on the
  taskbar/Dock edge, get the zoomies, and sometimes sit under your cursor looking up at it.
* **Pet them** — click a cat for a happy hop and hearts (four quick clicks and she gets
  annoyed and runs off); hover to make her purr.
* **Pick them up** — drag a cat by the scruff, perch her on an icon or window edge, or
  flick her across the screen.
* **Open the care card** — double-click a cat for her food / water / happy / energy stats
  (energy is an iPhone-style battery above each cat; sleeping recharges it).
* **Play** — throw a ball, bring out a toy mouse, a laser dot or a feather wand that
  follows your cursor, or trigger zoomies for both cats.
* **Feed them** — put out a dinner bowl or a water fountain, or drop treats; hungry and
  thirsty cats say so and walk over to eat and drink.
* **Teach tricks** — jump, high five, follow me, stretch, groom, nap.
* **Let them play together** — play-fighting, tag, grooming each other and cuddle naps,
  started by you or by the cats themselves.
* **Listen** — real cat recordings (meows, mews, trills, purrs, hisses, yowls) with
  Off / Quiet / Normal volume; each cat has her own voice, panned to her side of the screen.
* **Start automatically with your computer** — optionally configure the app to launch
  itself at startup/login, so Carol and Mina are already on your desktop when you sign in
  (right-click the tray/menu-bar icon → *Start automatically when I log in*; works on
  Windows, macOS and Linux, both for the built app and when running from source).
* **Make it yours** — cat size, which cats show, cursor-chase frequency, which display
  they live on, and hide/show anywhere with **Ctrl+Alt+P** (Cmd+Alt+P on Mac).

## Screenshots

**Playing** — chasing the ball and hunting the laser dot.
![Carol running after the ball while Mina hunts the laser dot](docs/shots/06-laser.jpg)

**Food & water** — the care card's Food tab, dinner bowl and water fountain.
![Carol's care card on the Food tab, with dinner bowl and water fountain](docs/screenshot-food.png)

**Nap time** — sleeping recharges the energy battery.
![Carol and Mina asleep, energy batteries recharging](docs/shots/03-sleep.jpg)

**În română** — the whole interface in Romanian (Tricks tab shown).
![Interfața în română: cardul Minei pe tab-ul Trucuri](docs/screenshot-ro.png)

**On Windows** — roaming the taskbar.
![Carol and Mina on a Windows desktop, above the taskbar](docs/screenshot-windows.png)

**On Linux** — supervising your terminal (AppImage, no install).
![Carol and Mina on a Linux desktop next to a terminal](docs/screenshot-linux.png)

**Zoomies!** — both cats in full sprint.
![Carol and Mina sprinting at each other with the ball](docs/shots/09-wheee.jpg)

**Jump & high five** — tricks in action.
![Mina mid-jump while Carol gives a high five](docs/shots/02-play-hearts.jpg)

## Run it (from source)
Needs [Node.js](https://nodejs.org) (LTS) once.

* **Windows:** double-click `start-windows.bat`
* **macOS:** double-click `start-mac.command` (first time: right-click → Open)
* **Linux:** in a terminal: `npm install` then `npm start`
* or in a terminal on any platform: `npm install` then `npm start`

A cat-face icon appears in the system tray / menu bar. Right-click it (or right-click a cat) for the menu.
**Start at login:** right-click the tray / menu-bar icon → *Start automatically when I log in*. It works both for the built app
and when you run from this folder (on a Mac it adds `~/Library/LaunchAgents/com.carolandmina.deskpets.plist`; on Windows a
Startup entry; on Linux `~/.config/autostart/carol-and-mina.desktop`). Untick it to remove. If you move the folder later, open the app once from the new place so it updates the path.

**Language:** menu → *Language / Limbă* → English or Română (menus, care card, status lines and speech bubbles).

Hide/show cats anywhere with **Ctrl+Alt+P** (Cmd+Alt+P on Mac).

## Make a standalone app (no Node needed afterwards)
* Windows: `npm run dist:win`  → `dist/Carol and Mina*.exe` (portable)
* macOS:   `npm run dist:mac`  → `dist/*.dmg` + zip (build this on a Mac; unsigned, so right-click → Open the first time)
* Linux:   `npm run dist:linux` → `dist/*.AppImage`

## How to play
| You do | Cat does |
|---|---|
| Click a cat | Happy hop + hearts. Wakes a sleeping cat. 4 quick clicks = annoyed, runs off |
| Drag a cat | Picks it up (swings from the scruff). Place it gently on an icon or window edge and it perches there; flick it and it is thrown to the floor |
| Hover on a cat | Purrs (hearts) |
| Shake/move the cursor fast near a cat | May chase it and pounce |
| **Double-click a cat** | Opens her **care card**: food / water / happy / energy, plus Play, Food, Tricks and Me tabs |
| Drag the card's top (roof, name or stats) | Moves the card anywhere; each cat's card remembers its spot |
| Care card → Play | Throw ball, toy mouse, laser dot, feather wand (follows your cursor), zoomies for both cats |
| Care card → Food | Dinner bowl, water bowl, a treat for her, or a treat dropped at your cursor |
| Care card → Tricks | Jump, high five, follow me, stretch, groom, nap (recharges energy) |
| Right-click a cat / tray icon | Pet, Come here, Chase cursor, Jump, Stretch, Groom, Nap, Toss a ball, size, which cats, chase frequency, start at login, display |

### Care stats
Each cat has **food, water, happy and energy** (shown as paws + % on the care card, saved between runs).
Energy is an iPhone-style **battery** above each cat and on her care card: red up to 20%, yellow to 50%, light grey to 80%, green above. A yellow ⚡ means she is asleep and charging. Turn it off in the menu: *Show energy battery*.
They drift down slowly: food in ~1.5 h, water in ~1 h, happiness in ~2 h. Running and playing use energy;
**sleeping recharges it** (a ~4 minute nap fills it up). Tired cats nap on their own, and with an empty battery
they refuse toys ("too sleepy...") until they have slept. Hungry or thirsty cats say so, and walk to any bowl you put out.

### Playing together
Carol and Mina play with each other on their own: **play-fighting** (taking turns pouncing, then a swatting tussle),
**tag** (one runs, the other chases, roles swap on every catch), **grooming each other**, and **cuddle naps** side by side
when they are both tired. Start any of these yourself from the care card or the menu (*Play together*). Grabbing either cat ends the game.

### Sounds
They meow, mew, trill (mrrp), chirp, chatter at the laser dot and toy mouse ("ek-ek-ek"), purr when you pet or hover them,
growl during play-fights, hiss when annoyed, yowl when they are really hungry, and yawn when sleepy. Carol's voice is a bit lower than Mina's,
and sounds come from the side of the screen the cat is on. Meows, mews, trills, purrs, hisses and yowls are real cat recordings
(freely licensed, from Wikimedia Commons; credits in `assets/sounds/CREDITS.md`), with a few takes of each so they don't repeat.
Mina plays them slightly higher. Growls, chattering and yawns are still generated live.
Volume: menu → *Sounds (meows & purrs)* → Off / Quiet (default) / Normal.

### Running around
Both cats roam and sprint across the whole screen, get the zoomies (often together, one chasing the other),
and sometimes come and sit under your cursor looking up at it, like Pickle.

Cats rest on the top edge of the taskbar / Dock (the work-area edge), nap there, and visit each other.

## Files
* `assets/carol`, `assets/mina` – 32 transparent frames per cat (8 animations x 4 frames), cut from the high-res sheets in `assets/sheets` (drawn with smooth scaling, so they stay crisp on Retina screens)
* `renderer/pet.js` – animation + behaviour engine · `main.js` – overlay window, tray, menus
* Settings are saved automatically in your user profile.

## Notes
* Perching is by position: the cat stays where you put it (it does not read other windows' geometry), so if you move that window, the cat stays put and later hops down on its own.
* Multi-monitor: the cats live on one display; pick it in the menu → Display.

## Prebuilt apps (if you downloaded them)
Download from the [Releases page](https://github.com/ionutmariusdutan/carol-and-mina-desktop-cats/releases/latest).
* **Windows:** download the portable `.exe` and double-click it — nothing to install
  (it is unsigned, so Windows warns twice: when downloading in Edge/Chrome —
  *"isn't commonly downloaded"* → click **…** next to the download → **Keep**, then in the
  SmartScreen dialog open the **Delete** dropdown → **Keep anyway**; and when opening it —
  SmartScreen: **More info → Run anyway**).
* **macOS:** unzip the arm64 (Apple Silicon) or x64 (Intel) zip. These were built on Linux so they are not code-signed. In Terminal run:
  `xattr -cr "Carol and Mina.app" && codesign --force --deep --sign - "Carol and Mina.app"` then open it.
  On first run macOS may still block it: open **Settings → Privacy & Security**, scroll all the way down
  in the right-hand section, and click **Open Anyway** next to the Carol and Mina message, then confirm **Open**.
  If that is any trouble, `start-mac.command` (run from source) is the reliable route.
  **Upgrading on macOS:** quit the app manually first (menu/tray → Quit), copy the new
  `Carol and Mina.app` from Downloads into Applications and confirm **Replace** when macOS
  asks, then finish with **Settings → Privacy & Security → Open Anyway**. Your profile is kept.
  ⚠️ If macOS shows a dialog with **Move to Trash** and **Done**, click **Done** — never
  **Move to Trash** — then go to **Settings → Privacy & Security → Open Anyway**.
  🔐 macOS may also ask for your login keychain password ("Carol and Mina Safe Storage").
  That is the app decrypting your saved GitHub sign-in token (used only to publish your
  own cats). It only appears if you have signed in to GitHub from the app before —
  if you never publish a cat, you will never see it. The password is checked locally by macOS and never leaves your Mac.
  Click **Always Allow** so it does not ask again for this version. Denying is safe too —
  the app works normally, you just sign in to GitHub again when publishing.
* **Linux:** download the `.AppImage` (x64 or arm64), make it executable and run it — no install needed.
  Debian/Ubuntu users can instead install the `.deb`: `sudo apt install ./carol-and-mina-desktop-pets_4.2.0_amd64.deb`
  ```bash
  chmod +x "Carol and Mina-4.2.0.AppImage"
  ./"Carol and Mina-4.2.0.AppImage"
  ```
  Or right-click the file → Properties → Permissions → *Allow executing file as program*, then double-click it.
  To start it automatically at login, right-click the tray icon → *Start automatically when I log in*
  (this writes `~/.config/autostart/carol-and-mina.desktop`; untick to remove).
  Works best on X11; on Wayland it runs through XWayland, so the cats may not stay above every window
  or follow you across workspaces. If the tray icon does not show, right-click a cat for the menu,
  and use **Ctrl+Alt+P** to hide/show them.

## Code signing policy
Free code signing provided by [SignPath.io](https://about.signpath.io/),
certificate by [SignPath Foundation](https://signpath.org/).
See [CODE_SIGNING_POLICY.md](CODE_SIGNING_POLICY.md) for team roles, the build
and signing process, and the privacy statement.

> Status: our SignPath Foundation application was not approved yet (the
> project needs more public visibility first), so Windows builds are
> **not yet signed** and Windows shows "Unknown publisher" and SmartScreen
> warnings (see the download steps above). We plan to reapply as the
> project grows.

## Contributing

Anyone can contribute — code, community cats, ideas or bug reports. See [CONTRIBUTING.md](CONTRIBUTING.md).
