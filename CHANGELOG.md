# Changelog

## 5.1.1 — 2027-01-01
- Fix "Move to Display N" on macOS: the overlay window now moves to the target
  display (macOS clips a spanning window to one screen, so the cat vanished).

## 5.1.0 — 2026-12-30
- Move cats between displays: new "All displays" mode (Settings → Display) spans the
  whole virtual desktop, so cats can be dragged from one monitor to another.
- Care card: "Move to Display N" buttons (shown with multiple monitors) and a
  Settings shortcut button.
- Mobile v5 in development (Android overlay + iOS companion, see mobile/).

## 4.2.0 — 2026-12-30
- Create-your-cat wizard now asks Gemini for TWO 2K sheets (4x8, 32 large poses each, 64 frames) and slices both.
- Breed catalogue trimmed to Carol, Mina + 6 popular breeds (smaller download, Carol/Mina quality untouched).
- Community cats list in Settings: browse cats published by their owners, preview
  name/breed/owner/bio, add one to your desktop with one click.
- Breed picker in the wizard (Purina breed list) with automatic description and
  personality traits per breed; breed + bio saved and published in profile.json.
- GitHub consent checkbox next to each custom cat — can be given any time after creation.
- Pull request status refreshes when Settings opens: merged shows "Published on GitHub".
- Wizard step 1 Next activates live when typing the name.
- New expanded 64-frame Carol & Mina sprite sheets (8 frames per animation, smoother motion).
- Laser pointer trail, yarn ball with rolling strands, richer hearts, "wheee!",
  click sparkles, optional name + happiness badges (Settings → General).

## 4.1.0 — 2026-12-29
- Publish your custom cat on GitHub (only with your explicit consent): sign in with
  GitHub in Settings, the app opens a pull request; it goes public only after approval.
- Withdraw your published cat from GitHub at any time (removal pull request, own cat only).
- Fixed: the wizard sheet upload could silently do nothing (Next stayed greyed out);
  slicing now works and errors are shown.
- Fixed: Export profile button now downloads the profile file.
- Wizard step 2 now says to download both Carol and Mina reference sheets.
- Wizard simplified: step 1 is just the cat name — photos are attached in Gemini, not uploaded in Settings.

## 4.0.1
- Fixed downloading the Carol/Mina reference sheets in the Create your own cat wizard: native Save dialog, file written where you choose, result logged to app.log.

## 4.0.0

- **Create your own cat** — guided pack in Settings: add at least 8 photos
  (front + side), copy the ready-made Gemini/Nano Banana prompt, download the
  Carol/Mina reference sheet, generate a 32-pose sprite sheet, upload it back
  and the app slices it automatically (background removal, 200x160 sprites)
  with a visible progress wizard. Name her, set personality traits, and she
  joins your desktop. Profiles are local by default; publishing to the public
  GitHub list is opt-in consent only (future feature).
- **13 new breeds**: Chartreux, Devon Rex, Egyptian Mau, Exotic Shorthair,
  German Rex, Havana Brown, Korat, Kurilean Bobtail, LaPerm, Maine Coon
  (larger by default), Manx, Munchkin (smaller by default) and Nebelung —
  32 poses each, own traits/bios (EN/RO), marked NEW in the Settings gallery.
- Export a custom cat profile as `.json` and import it on another computer
  (Settings → My cats).

## 3.1.1

- Diagnostic log (`app.log` in the app data folder): start line, per-minute
  heartbeat with each cat's position/activity, renderer errors. New
  "Open logs folder" item in the app menu.
- macOS builds are now ad-hoc signed, fixing "app is damaged" on Apple
  Silicon (still not notarized: use Open Anyway on first run).
- Two bowls: pressing Dinner/Water again adds a second bowl/fountain, and
  cats split between them, each with her own.
- Sleeping cats no longer lie on top of each other: cuddle naps are side
  by side, and a cat shuffles to a free spot before sleeping.
- The update notice is now sticky for 30 minutes and cannot be overwritten
  by play chatter: one cat announces the new version, the other says where
  to update (Menu → ⬆ Update).

## 3.1.0

- Carol and Mina are now labelled by their breed — Persian — in the breed gallery and care card, with Persian breed details in their bios and calmer, Persian-like traits.
- More realistic eating and drinking: cats stand closer, dip their head to the bowl and bob — fast little laps for water (with droplets), slower chews for food (with crumbs) — pausing now and then to lift their head and look around.
- Treats now look like real baked cat biscuits — fish, star and heart shapes in orange/golden tones, tumbling as they fall.
- Remove an added cat quickly: right-click her and choose "Remove this cat…", or use "Remove a cat…" in the app/tray menu (with confirmation), without opening Settings.

## 3.0.0

- **Add cats by breed** — 8 new breeds join Carol and Mina: Russian Blue,
  Abyssinian, American Shorthair, Birman, Bombay, British Longhair,
  British Shorthair and Burmese. Each has her own 32-sprite set, bio,
  favourite toy and personality traits (energy, vocality, sociability, size)
  that actually change behaviour: an Abyssinian zooms more, a Burmese talks
  more, a British Shorthair naps more, a British Longhair is bigger.
- **Cat profiles** — up to 12 cats: add, rename, enable/disable, reorder or
  delete profiles. Carol and Mina keep their names, settings and care stats.
- **Settings window + shorter menu** — the tray/menu-bar menu is now short
  (care cards, Add a cat, Feed, Play, Settings, Hide, updates, Quit); size,
  sounds, language, quiet hours, accessories, cursor chasing, display,
  battery and start-at-login moved into a proper Settings window with a
  searchable breed gallery and animated preview.
- **Movable fixed objects** — drag the food bowl, water fountain, cardboard
  box or scratching post anywhere, even onto a higher line (like a window
  edge): the cats run underneath and jump up onto the object's line to eat,
  drink, sit in the box or scratch. A cat inside the box rides along.

## 2.0.2

- **Upgrade takeover** — launching a newer build while an older one is
  running now closes the old instance automatically (found via pid file or
  process name) and keeps the profile: settings, cat names, disabled cats,
  autostart and care stats are preserved.
- **Visible update notice** — the automatic update check (1 minute after launch and
  every 6 hours) now also announces a new version with a cat speech bubble,
  not only a menu item.

## 2.0.1

- **Version info** — the installed version now shows in the tray/menu-bar
  tooltip on hover, as a "Version x.y.z" item in the app menu, and at the
  bottom of the care card's *Me* tab.

## 2.0.0

- **Update check** — the app checks GitHub Releases at startup (and from the menu,
  *Check for updates*); when a newer version exists, the menu shows an
  "⬆ Update available" item that opens the release page.
- **Quiet hours** — menu → *Quiet hours*: Off, Night (22:00–08:00) or Work hours
  (09:00–17:00). During quiet hours the cats mostly sleep, with no sounds and no
  speech bubbles.
- **Cardboard box & scratching post** — new toys in the Play tab (and the tray menu):
  a cat climbs into the box and pokes her head out; the scratching post gets a
  proper claw workout.
- **Treat-catching game** — 30 seconds of falling treats, both cats chase them,
  with a live score HUD and a final score bubble.
- **Accessories** — menu → *Accessories*: bow, collar with bell, hat, or
  *Holiday (auto)* (Santa hat in December, witch hat on 31 October, bow otherwise).
- **Rename your cats & custom phrases** — in the care card's *Me* tab you can rename
  each cat and add your own speech-bubble lines; they pop up randomly now and then.
- **Daily journal** — the *Me* tab shows today's zoomies, naps, pets, treats caught,
  games played and best score (resets each day).
- **New languages** — Español, Français and Deutsch join English and Română
  (menus, care card, status lines and speech bubbles).
- **Linux packages** — `.deb` builds alongside the AppImage, for both x64 and arm64
  (`npm run dist:linux`, `npm run dist:linux:arm64`).
- **Windows icon** — `scripts/build-windows.sh` builds the portable `.exe` with the
  cat-face icon and version metadata embedded (needs Wine when building on Linux).

## 1.7.0

- First public release: Carol and Mina, two pixel-art desktop cats for Windows,
  macOS and Linux (Electron) — they roam, play, nap on the taskbar/Dock, meow and
  purr, with a care card (food / water / happy / energy), toys, tricks, real cat
  recordings, English/Română and optional start at login.
