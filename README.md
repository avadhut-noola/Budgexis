# <img src="icons/logo.svg" alt="" width="36" align="top"> Budgexis

A monthly budget you can pick up and move. Add what you earn, then drop each expense into needs, wants or savings and see how close you are to the 50/30/20 rule.

Live: https://avadhut-noola.github.io/Budgexis/

![Budgexis in day mode, with expenses as coins in three bins](docs/day.png)

## How the tray works

The three bins are as wide as their share of your income: 50, 30 and 20. Each expense is a coin, and its area matches its amount. The dotted line is the goal. The darker level behind the coins shows exactly how much of the goal you have used.

- Drag or throw a coin into another bin to change its category.
- Drag the black handles under the tray to try a different split, such as 60/20/20.
- Hover over a coin to see its amount and its share of your income.
- Click a coin to find it in the entries list.
- **Shake** the tray to settle it. Keep shaking and it cracks a little further each time, until the whole page falls apart and you can throw the pieces around. One button puts it back.
- **Play carrom** slides your coins onto a carrom board. Pocket one to see what you would keep without it. Your budget stays as it was.

![The page after one shake too many](docs/broke.png)

You can change your budget from the keyboard too. The entries list has a category menu for every expense, and the handles move with the arrow keys.

## Adding entries

1. Choose income, needs, wants or savings.
2. Say what it is, such as "Salary" or "Groceries".
3. Type the amount, or tap banknotes to count it out. Amounts round to the nearest ₹10.
4. Press Enter or the add button.

Not sure about a want? A coin appears in the form when you choose Wants. Heads you buy it, tails you leave it a day.

Entries are saved in your browser and are not sent anywhere. Removing an entry, moving one or emptying the tray can be undone for a few seconds.

## PDF report

The report puts the month on one page: what is left, the tray with its coins, and every entry under its category. Long months run on to more pages.

![The PDF report](docs/report.png)

## Night mode

The page opens in light mode. Pull the lamp cord in the top right corner and the bulb goes out. Yank it four times in a row and the fuse blows, which leaves you with a torch until you fix it.

![Budgexis in night mode](docs/night.png)

Sound is off until you turn it on. If your device asks for reduced motion, coins land without the fall and the tray cannot be shaken.

## Running it

There is no build step. Open `index.html`, or serve the folder with any static server.

| File | What is in it |
|---|---|
| `js/store.js` | Entries, totals, the split, and saving to the browser |
| `js/tray.js` | The coin tray |
| `js/app.js` | The form, the entries list and undo |
| `js/report.js` | The PDF report |
| `js/lamp.js`, `js/powercut.js` | Night mode, and the blown fuse |
| `js/carrom.js` | Carrom on the tray |
| `js/coin.js` | The coin in the form |
| `js/collapse.js` | Shaking the tray until the page breaks |
| `icons/` | The logo, and a simpler cut of it for browser tabs |

## Ideas for later

- [ ] Cloud backup and sync across devices
- [ ] Alerts when a category is close to its limit
- [ ] Spending trends across months
- [ ] CSV and Excel import and export
- [ ] Recurring income and expenses
- [ ] Other currencies

## Contributing

Bug fixes, features from the list above, design improvements, documentation and tests are all welcome.

1. Fork the repository.
2. Create a branch: `git checkout -b feature/your-feature`
3. Commit your changes and push the branch.
4. Open a pull request.

Found a bug or want something added? Open an issue.

## Credits

- [Matter.js](https://brm.io/matter-js/) for the physics (MIT)
- [Number Flow](https://number-flow.barvian.me/) for the rolling numbers (MIT)
- [Anek Latin](https://github.com/EkType/Anek) by Ek Type (OFL)
- [Lucide](https://lucide.dev/) for the icons (ISC)
- [jsPDF](https://github.com/parallax/jsPDF) for the report (MIT)
- The falling pieces were inspired by [Gravity](https://www.fancycomponents.dev/docs/components/physics/gravity) from Fancy Components

## Contact

Built by Avadhut Noola: [LinkedIn](https://www.linkedin.com/in/avadhut-noola), [GitHub](https://github.com/avadhut-noola/), [email](mailto:avdhutnula@gmail.com)

MIT licensed. See [LICENSE](LICENSE).
