# telly

telly turns YouTube into a calm, full-window app that you control from the keyboard. You describe what you're interested in, and an AI model of your choice picks the videos and music. It learns from what you watch. It leaves out Shorts.

![telly's Videos tab, with each video labelled with the interest it was found for](screenshot.jpg)

You can use telly without AI too. It then shows the videos YouTube picks for you, in the same simple layout.

## Install

You need Chrome, or another browser built on Chromium, such as Edge or Brave.

1. [Download telly](https://github.com/siliconwitch/telly/archive/refs/heads/main.zip) and unzip it into a folder that you'll keep. The browser loads telly from there every time it starts.
2. Open `chrome://extensions` in the browser.
3. Turn on **Developer mode**.
4. Select **Load unpacked** and choose the `extension` folder inside the folder you unzipped.
5. Open <https://www.youtube.com/>. telly replaces YouTube's front page.
6. Press `Ctrl-A` and choose **Sign in**, if you aren't signed in to YouTube.

To update telly, download it again, replace the files in the same folder, and select the reload button on telly's card in `chrome://extensions`.

## Use

Press `?` at any time to see the keys that work where you are. These are enough to start:

| Key | What it does |
| --- | --- |
| Arrow keys | Move between videos |
| `Enter` | Play |
| `esc` | Go back |
| `1` `2` `3` | Open Videos, Music or History |
| `/` | Search |
| `c` | Open the video's channel |
| `a` | Show what you've watched, and what the AI learned from it |
| `Ctrl-A` | Accounts and the AI API key |

While a video plays, press `s` for settings such as quality, speed and subtitles.

## Turn on the AI

You can use an online AI service, which is the quickest to set up, or [run the AI on your own computer](#run-the-ai-on-your-own-computer), which keeps your data at home.

For Claude, which telly uses unless you choose another service:

1. Create an API key in the [Claude Console](https://platform.claude.com/keys/api-keys). You pay for what telly uses, separately from any Claude subscription.
2. In telly, press `Ctrl-A` and choose **AI API key**.
3. Paste the key and press `Enter`.
4. Refresh the page.

Then tell the AI what you like.

## Choose your interests

Your interests go in a plain text file called `config.toml`, in a folder called `telly` inside a folder called `.config`:

| System | Where the file goes |
| --- | --- |
| Windows | `C:\Users\you\.config\telly\config.toml` |
| macOS | `/Users/you/.config/telly/config.toml` |
| Linux | `/home/you/.config/telly/config.toml` |

1. Create the two folders. On Windows, use File Explorer. On macOS and Linux, run this in a terminal:

   ```sh
   mkdir -p ~/.config/telly
   ```

2. In a text editor, copy this example and replace the interests with your own.
3. Save it in the `telly` folder as `config.toml`. Check that the editor didn't add `.txt` to the name.
4. Refresh the page. Do this after every change to the file.

```toml
[interests.videos]
Woodworking = "Hand tool woodworking and furniture builds. No product reviews"
Space = "Rocket launches, space missions and astronomy explained"
"Train travel" = "Scenic and long distance train journeys"

[interests.music]
"Live jazz" = "Live jazz sets and full concerts"
"Deep house" = "Long, mellow deep house mixes for working"
```

Each line is one interest:

- **The name**, before the `=`, is the label you see on the video. Put it in quotes if it has a space.
- **The description**, after the `=`, is what the AI reads. Write it the way you'd explain your taste to a friend.

Some tips:

- Be specific. "Restoring old Japanese motorcycles" finds better videos than "motorcycles".
- Say what you don't want, such as "No reaction videos".
- Split different tastes into separate interests. telly searches for each one.
- Put video interests and music interests under their own headings. They fill different tabs.

## How the AI picks

**It collects videos from three sources.** These are your YouTube feed, the channels you subscribe to, and searches for your interests. The AI writes three different searches for each interest, and aims for new videos and lesser-known creators. The label on each video says where it came from: Recommended, Subscription or the name of the interest.

**It keeps the good ones.** telly removes the videos you've already watched, then shows the AI about 30 at a time from each source. The AI keeps what fits you. It leaves out clickbait, scaremongering, highly polarised and attention-hogging videos from your feed. telly then takes one video from each source in turn, so no source takes over.

**It learns from what you play.** telly doesn't need you to like anything. It looks at how much you played:

| You played | What telly learns |
| --- | --- |
| A little | You didn't want it right now. It can come back later. |
| About half, then left | You got bored. The AI shows you less like it. |
| Most of it | You enjoyed it. The AI looks for more like it. |

The AI then compares what you played with what was said in the video, and writes a short verdict: what held your interest and what lost it. It reads your latest 100 verdicts each time it picks. Press `a` to read them yourself.

**Music keeps the mood going.** The Music tab works the same way, except that songs you've heard can come back. When a song ends, the AI picks a similar one. After a long mix, it picks another long mix.

### What the AI service sees

telly sends the AI service:

- your interests
- details of the videos it chooses from, such as the title, channel and length
- the title and channel of each video you play, how much of it you played, and its transcript or description
- your latest verdicts

It doesn't send your name, email address or YouTube password. Your play records and verdicts are stored only in your browser. If you run the AI on your own computer, none of this goes to an AI company. YouTube still sees what you watch, as it always does.

## Run the AI on your own computer

[LM Studio](https://lmstudio.ai/download) is a free app that runs AI models on your computer. It works best with 16 GB of memory or more.

1. Install [LM Studio](https://lmstudio.ai/download) and open it.
2. In the **Discover** tab, search for `qwen/qwen3-4b-2507` and download it. It's a small model that suits most computers.
3. In the **My Models** tab, select the gear icon beside the model and set its **context length** to `16000`.
4. In the **Developer** tab, start the server. If you don't see the tab, turn on Developer mode in LM Studio's settings.
5. Add these lines to your [`config.toml`](#choose-your-interests):

   ```toml
   [ai]
   endpoint = "http://localhost:1234/v1/chat/completions"
   model = "qwen/qwen3-4b-2507"
   ```

6. In telly, press `Ctrl-A`, choose **AI API key**, type any word, such as `local`, and press `Enter`.
7. Refresh the page.

LM Studio's server must be running while you use telly. The first videos can take a while to appear.

If the picks aren't good enough and your computer has memory to spare, download a larger model and put its name after `model =`.

## If something goes wrong

When something fails, **Error log** appears in red at the top. Press `e` to read it.

- **The AI service can't be reached:** check your network connection. For a local AI, check that LM Studio's server is running.
- **The AI service returned 401:** the API key is wrong. Press `Ctrl-A` and enter it again.
- **The error mentions the context length:** set a larger context length for the model in LM Studio.
- **The videos have no interest labels:** check that the config file is in the right folder and that you've entered an API key, then refresh the page.

## All settings

Every setting is optional. Add only the lines you want to change to `config.toml`, then refresh the page. These are the defaults:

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

# One interest per line, none by default.
[interests.videos]

[interests.music]

# Any AI service that accepts OpenAI's chat completions format.
[ai]
endpoint = "https://api.anthropic.com/v1/chat/completions"
model = "claude-haiku-5-5" # or "claude-sonnet-5-6" for better picks

# OpenAI:     https://api.openai.com/v1/chat/completions
# OpenRouter: https://openrouter.ai/api/v1/chat/completions
# LM Studio:  http://localhost:1234/v1/chat/completions
# Ollama:     http://localhost:11434/v1/chat/completions
#             Start it with OLLAMA_ORIGINS=chrome-extension://*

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

# An image in the same folder as config.toml to show behind the lists, such as
# "wallpaper.jpg".
wallpaper = ""
wallpaper_blur = 20      # in pixels
background_opacity = 0.6 # how much the background color covers the image, 0 to 1
```
