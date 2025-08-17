# What was I doing. Simple single-file task management in Obsidian

An Obsidian companion to Brett Terptstra's [doing CLI tool](https://github.com/ttscoff/doing). It allows to visualize and interact with the doing database file (in [TaskPaper](https://www.taskpaper.com/) format) from within Obsidian. It manages tag compatibility to make it easy to search terms within the Obsidian database.

> [WARNING!] this project was fully vibe coded on a couple of hours so expect it to be unstable. Make sure to backup your `doing` file to avoid data loss.

## Quickstart

- Set the doing configuration (in `~/.config/doing/config.yml`) to store the `doing_file` somewhere within the obsidian folder. Remember to copy the file to the appropriate location.

```yml
# config.yml
# ...
doing_file: '~/Documents/Obsidian/What was I doing.md'
# ...
```

- [Install](#installation) the plugin from community plugins in obsidian. You should see a new ribbon icon. Clicking it will open the configured file in reading mode with the rendered task list.

## Installation

### For Users

1. Download the plugin from Obsidian Community Plugins
2. Enable "What was I doing" in your plugin settings
3. Configure the file path if needed (default: `'What was I doing.md'`)

### Manual Installation

1. Download the latest release
2. Extract to `.obsidian/plugins/what-was-i-doing/`
3. Enable the plugin in Obsidian settings

## Development

```bash
# Install dependencies
npm install

# Development build (watch mode)
npm run dev

# Production build (minified)
npm run build

# Type checking only
npm run check
```

## License

MIT
