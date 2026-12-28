# Open points

## To build

### YouTube access

- Do everything in the extension, with no local service. An unpacked extension loaded with `--load-extension` can read a TOML file outside its own folder through a `file://` URL.
- Test fetching a transcript from a signed-in page. It is the only part of the extension route not tested yet.

### AI

- Use Claude Haiku 5.5 (`claude-haiku-5-5`) to choose videos and write verdicts. It suits high-volume classification at low cost.
- Save the API key in the extension's own storage. YouTube's scripts can read a cookie or `localStorage` entry on youtube.com.

### Launching

- Replace YouTube Music on Mod+Y on `mist`, in a borderless window.
- Replace the YouTube TV interface on Mod+1 on `haven`, full screen.
