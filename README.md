# Doing - TaskPaper Plugin for Obsidian

An Obsidian plugin that manages a single `Doing.md` file with TaskPaper format. The file renders beautifully in Obsidian with proper formatting, tag integration, and interactive task management.

## Features

- **Single File Management**: Focuses on managing one `Doing.md` file with TaskPaper format
- **Auto-Creation**: Automatically creates `Doing.md` with proper structure if it doesn't exist
- **TaskPaper Rendering**: Renders TaskPaper content beautifully in Obsidian reading view
- **Interactive Tasks**: Click checkboxes to toggle task completion
- **Tag Integration**: TaskPaper tags automatically integrate with Obsidian's tag database
- **Date Support**: Visual date indicators for start, due, and completion dates
- **Quick Commands**: Fast commands for opening the file and adding tasks

## Default File Structure

The plugin creates a `Doing.md` file with this structure:

```
# Doing

Current:

Next:

Later:

Done:
```

## TaskPaper Format

Use TaskPaper syntax in your Doing.md file:

```
# Doing

Current:
- Work on project proposal @work @due(2024-01-15)
- Review code changes @dev @priority(high)

Next:
- Plan team meeting @work
- Update documentation @docs

Later:
- Research new tools @research
- Clean up old files @maintenance

Done:
- Fixed login bug @dev @done(2024-01-10)
- Sent project update @work @done(2024-01-09)
```

## Commands

- **Open Doing file**: Quickly open your Doing.md file
- **Add new task**: Add a task directly to the Current section
- **Toggle task done status**: Add/remove `@done` tag with current date
- **Add tag to current line**: Interactively add TaskPaper tags
- **Add due date**: Add `@due` tag with specified date

## Settings

- **Doing file path**: Configure the path to your Doing.md file (default: `Doing.md`)
- **Auto-create Doing file**: Automatically create the file if it doesn't exist
- **Add tags to database**: Integrate TaskPaper tags with Obsidian's tag system

## TaskPaper Tags

TaskPaper tags use the `@tag` or `@tag(value)` format:

- `@priority(high)` - Priority tag with value
- `@due(2024-01-15)` - Due date
- `@start(2024-01-10)` - Start date  
- `@done(2024-01-12)` - Completion date
- `@context(work)` - Context tag
- `@waiting` - Simple tag without value

## Date Display

Dates are rendered with visual indicators:
- 📅 Start date (`@start`)
- ⏰ Due date (`@due`)
- ✅ Completion date (`@done`)

## Installation

1. Copy plugin files to `.obsidian/plugins/taskpaper-obsidian/`
2. Run `npm install && npm run build`
3. Enable the plugin in Obsidian settings
4. Configure settings as needed

## Development

```bash
npm install
npm run dev
```

## License

MIT