# Contributing to Carol and Mina

Thanks for your interest! Anyone can contribute — code, cats, ideas or bug reports.

## Add your cat (no coding)
Use the in-app wizard: **Settings → Create your own cat**, generate the two
sprite sheets with Google Gemini following the built-in prompt, then press
**Publish on GitHub**. Your cat arrives as a pull request and is added to the
community gallery once approved.

## Code contributions
1. Fork this repository and create a branch.
2. Make your change. Keep it focused — one feature or fix per pull request.
3. Test locally (see below) and open a pull request describing what and why.

## Run from source
```bash
npm install
npm start
```

## Build packages
```bash
npx electron-builder --win portable   # Windows
npx electron-builder --mac zip        # macOS
npx electron-builder --linux AppImage deb
```

## Bug reports and ideas
Open a GitHub Issue with your OS, app version (shown in the tray/menu) and
steps to reproduce. Screenshots help a lot.

## License
By contributing you agree your contribution is licensed under the MIT License.
