# telly

telly is a single-page YouTube app that runs in the browser. It is for one person who wants YouTube without its attention-hogging recommendations. An AI model that the user controls picks the videos and music, and learns from what the user watches.

## Principles

- The interface is clean, fast and minimal.
- Everything works from the keyboard.
- Wherever the interface names a function or feature that has a key, the key comes after the name, in bold, such as Videos **1**.
- Every action responds at once. While telly waits, it says what it is waiting for.
- A change at YouTube breaks only the part of telly that depends on it. The rest keeps working, and the error log says what stopped.
- The recommendation algorithm belongs to the user.
- telly has only the features that the user asks for, not everything that YouTube pushes. It leaves out Shorts everywhere.

## Features

### Tabs

- Has three tabs: Videos, Music and History.
- Shows each tab as a grid, four columns by three rows to a screen by default.
- Scrolls every tab endlessly.
- Switches to each tab, search and analytics with a single key.
- Runs full screen or in a borderless window.

### Without an AI API key

- Works as a re-skin of YouTube, with its content unchanged.
- Fills Videos with the feed and subscriptions, or only the feed when signed out.
- Fills Music with YouTube Music's home page.
- Needs any text as the key for a local model that has none.

### Search

- Has a search box that responds fast and works fully from the keyboard.
- Searches the history when the History tab is open.

### Channel

- Opens the channel of the focused or playing video with `c`, in the same grid as a tab.
- Shows all uploads except Shorts, newest first, with `v`, and playlists with `p`. A playlist plays from its start.
- Subscribes with `s` and unsubscribes with `u`.
- Searches inside the channel.
- Returns to the main tab with `esc`.

### Videos

- Blends three sources into one list:
  - Interesting videos from the feed, without highly polarised, scaremongering, clickbait or attention-hogging content.
  - Videos from subscriptions that the user may find interesting.
  - New content and creators found by searching for the user's video interests.
- Plays the list in order, one video after another, until the user exits and selects a different one.
- Skips to the next video with `Shift-N` and back to the previous one with `Shift-P`, in every list.

### Music

- Blends three sources into one list:
  - Music that matches the user's music interests, leaning on creators the user may not follow.
  - New music and the latest releases from subscriptions.
  - Music the user has listened to before, usually from YouTube Music's home page.
- Shows only songs and music videos, from YouTube and YouTube Music, not albums or playlists.
- Balances long mixes and live sets with single songs in every source.
- Generates what plays next and keeps the same vibe. A long mix or live set continues into a similar long one. Singles chain together within a sub-genre.

### History

- Lists every video in the account's YouTube history.

### Analytics

- Has an analytics view with no visible tab.
- Shows time watched per month, quarter and year, with music and videos separate.
- Lists the top creators and channels.
- Shows the verdict for each played video.

### Settings

- Reads a TOML config file that sets:
  - Whether Videos or Music opens by default.
  - The video interests and the music interests, as separate lists. Each has a name, shown on the thumbnail, and a description that the AI uses to find videos.
  - The AI endpoint and model. The default is Claude Haiku. Any service that accepts OpenAI's chat completions format works, such as Claude, OpenAI, OpenRouter or a local model.
  - The default playback quality.
  - The number of columns and rows in the grid.
  - The theme: font, text size, colors and a blurred wallpaper.
- Remembers one AI API key, for whichever service the config file names.

### Error log

- Shows "Error log **e**" in red beside Keybinds while there are errors, such as an AI service that can't be reached, a refused API key or no network connection.
- Lists each error in a popup, with the date and time in bold before its text.
- Copies the text of the selected error with `y`, and clears that error with `c`.
- Clears an error when what failed is tried again.

### Popup

- Scrolls when it doesn't fit the window.
- Shows the keys that work in the current view in a popup, opened with `?`.
- Switches accounts, signs in and signs out from the same popup, opened with `Ctrl-A`. It opens by itself when signed out.
- Sets the AI API key from the accounts popup. Once set, its entry shows the last four characters.
- Shows the player's settings, opened with `s`, and its live stats, opened with `t`, in the same popup while a video plays.

## Behaviour

### List

- Keeps enough videos ready below the screen that scrolling never waits for the AI to find more.
- Refreshes the list and returns to the top after three hours of inactivity.
- Pauses playback after three hours without a key press, except when playing the Music list.
- Never refreshes the list between videos. Leaving a video returns the user to the same list, even when that video is fully watched.
- Never adds a watched video to the Videos list. One already in the list stays there.

### Learning from what is played

- Judges each video by how much of it the user played:

  | Played | Video of 10 minutes or longer | Shorter video | Meaning |
  | --- | --- | --- | --- |
  | Little | Under 5 minutes | Under 50% | Not wanted right now. It stays in the list and can surface again. |
  | Some | 5 minutes to 70% | 50% to 70% | The user got bored. This is the negative signal. |
  | Most | Over 70% | Over 70% | Watched. |

- Never treats a long mix or live set as boring once 30 minutes of it have played.
- Counts every video in the YouTube history that telly never played as watched.
- Compares the time played with the video's transcript to find what holds the user's interest and what makes them click away. Uses the title, channel and description when the video has no transcript.
- Stores a verdict for each played video, and uses the verdicts to choose later videos.
- Keeps its play records and verdicts on the machine where the video played.
