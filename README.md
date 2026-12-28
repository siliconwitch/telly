# telly

A minimal, keyboard-driven YouTube app for the browser. An AI model picks what fills its Videos and Music tabs from your YouTube recommendations, your subscriptions and a list of your interests. Without an AI API key, telly shows YouTube's own picks.

## Install

1. Open `chrome://extensions` in Chromium.
2. Turn on **Developer mode**.
3. Select **Load unpacked** and choose the `extension` folder.

After changing the code, select the reload button on telly's card.

## Configure

telly works without a config file. To change a setting, create `~/.config/telly/config.toml` and add only the lines you want to change. telly uses the default for every line you leave out. Refresh the page to apply a change.

These are all the settings, with their defaults:

```toml
# The tab that opens first: "Videos" or "Music".
default_tab = "Videos"

# The playback quality: "auto", "4320p", "2160p", "1440p", "1080p", "720p",
# "480p", "360p", "240p" or "144p". When a video doesn't have it, telly plays
# the next one down.
quality = "auto"

# How many videos fit on the screen, as columns x rows, from 1 to 9 each. Fewer
# rows leave room for a larger text_scale.
grid = "4x3"

# One interest per line, none by default. The name is the label on the thumbnail.
# The description is what the AI model looks for. Quote a name with spaces.
[interests.videos]
# Cars = "Sports car reviews, test drives and road trips"

[interests.music]
# "Live jazz" = "Live jazz sets and full concerts"

# The AI model that picks the videos. Works with any service that accepts OpenAI's
# chat completions format, with the key set in telly's accounts popup. Refresh the
# page after setting it. For a local model without a key, set any text.
[ai]
endpoint = "https://api.anthropic.com/v1/chat/completions"
model = "claude-haiku-5-5" # or "claude-sonnet-5-6" for better picks

# OpenAI:     https://api.openai.com/v1/chat/completions
# OpenRouter: https://openrouter.ai/api/v1/chat/completions
# Ollama:     http://localhost:11434/v1/chat/completions

[theme]
# Any font from fonts.google.com or installed on this machine.
font = "Roboto"

# 1.2 makes all text 20% larger. Text overlaps on the thumbnails near 2.
text_scale = 1.0

# Any CSS color works.
background = "#0c0c0c"
foreground = "#f2f2f2"
muted = "#9a9a9a"  # closed tabs, channels and headings
accent = "#f2f2f2" # the open tab, the focused video and the selected row

# The label that shows each video's source.
recommended = "#7db7ff"
subscription = "#7fd693"
interests = "#f2b866"

# An image in ~/.config/telly to show behind the lists, such as "wallpaper.jpg".
wallpaper = ""
wallpaper_blur = 20      # in pixels
background_opacity = 0.6 # how much the background color covers the image, 0 to 1
```

## Run

Open <https://www.youtube.com/>. Other YouTube addresses show YouTube's own page.

Press `?` to see the keys that work where you are. While a video plays, press `s` for its settings and `t` for live stats. Press `Ctrl-A` to sign in, sign out, switch accounts or set the AI API key.
