# Deadly good poker

A Texas Hold'em game that makes you better at Texas Hold'em. You play against computer opponents with their own habits, and a coach grades your decisions.

Play it: https://more-minotaur.github.io/deadly-good-poker/

## Ways to play

- **The Long Night:** a run through six rooms. Good decisions build points and heat, charms bend the rules, every room has its own twist, and the House is waiting at the top.
- **Coach every move:** see the best play after each decision, and take back mistakes.
- **One hand** and **Ten hands:** play first, review afterwards.
- **Daily Five:** five hands a day, the same for everyone, with a result you can share.
- **Last One Standing:** six players and rising blinds.
- **Duel:** one opponent, winner takes everything.
- **Practice drills**, including one for reading people.

After a game you can rewind any mistake and play that spot again with the same cards.

It covers the people as well as the maths. Opponents have tells, lose their temper after big losses, and react to how you've been playing. A notebook keeps track of what you've seen each one do. They never see your cards.

## Mac app

[Download the latest version](https://github.com/more-minotaur/deadly-good-poker/releases/latest/download/Deadly-good-poker-mac.zip). It works on Apple and Intel Macs with macOS 12 or later.

1. Open the zip, then drag the app into your Applications folder.
2. Open it. The first time, macOS will say it can't check the app, because it isn't registered with Apple. Go to System Settings, then Privacy & Security, scroll down and choose Open Anyway.

You only do that once. When there's a new version, the app tells you and can update itself. You can also look yourself with Check for Updates in the menu bar.

## Running it yourself

It's plain HTML, CSS and JavaScript with no build step. Open `index.html` in a browser.

- `js/core.js`: rules, hand evaluator, opponents and coach
- `js/night.js`: rooms, charms and scoring for The Long Night
- `js/extra.js`: table talk, ranks, trophies and the beginner's guide
- `js/art.js`: pixel art, background, music and sounds
- `js/ui.js`: everything on screen
- `mac/`: the Mac app, its updater and the release script

Your progress stays in your own browser. Settings has a code for moving it to another one. No money is involved anywhere.
