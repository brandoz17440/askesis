# Askesis

A training log you set up with your own program. Askesis (ἄσκησις) is Greek for training. Musonius Rufus taught that a person is body and soul, so both need training.

Open the page on your phone, set up your program step by step, and log each session as you go. No account, no server. Your data stays in your browser.

## What it does

- **Today.** The day's workout fills the top of the screen with every exercise and today's weight, a big Start workout button, and the next four training days below it.
- **Log with a tap.** In a workout each set is a circle. One tap logs the full reps. Tap again to take a rep off. Hold a circle to change that set's reps or weight. Tap the weight to change it for the day and see the plates for each side.
- **Warm-up sets.** Barbell lifts get warm-up circles: two sets of five with the empty bar, then steps of up to 20 kg (45 lb) to the work weight. Deadlifts and rows start at 40% of it.
- **Rest timer.** Logging a set starts a timer that counts up and rings at your rest time: one time after a good set, a longer one after a missed set. No rest between warm-up sets, only after the last one.
- **Misses and deloads.** A miss repeats the weight. Missed sessions in a row at the same weight drop it by a set %, 3 sessions and 10% unless you change them in Lift defaults or for one lift.
- **Finish.** Finish shows the time, sets, weight lifted, any personal bests and each lift's weight for next time.
- **Cardio the same way.** Interval reps are circles too: tap a rep when it's done, hold it to enter its time or distance. One effort gets a Done circle that logs the plan, a stopwatch, and a lap counter for swims.
- **Guided setup.** Enter your height, weight, sex, age and heart rates, set your goals, then lay out the program: its phases, how many days each cycle runs and what each day holds. The builder takes it from there.
- **Goals.** Body targets (weight or any measurement), lift targets (1RM), cardio targets (a distance in a time) and event dates. Progress shows how close you are, and the Today screen counts down to your next event.
- **Programs of any shape.** Phases of 1 to 42 days, each repeated for as many cycles as you need. Weekly plans, 8-day rosters and 4-week waves all fit.
- **On dates, or when you can.** Pick in setup, and switch any time in Setup. On dates, day 1 lands on a start date and the cycle follows the calendar. When I can drops the dates: the program's training days become routines in order, each session saves to the day you do it, and Askesis keeps your place. Finish one and the next is up; start another routine or a blank session instead whenever you like. Cycles, by-cycle values and progression count sessions done. Just log it skips the program: start a blank session, add exercises as you go, and each lift fills in last time's sets, reps and weight. Plan becomes History: every session, newest first, a week at a time.
- **Changes at three levels.** Edit the phase plan, give one cycle its own version of a day, or change a single date.
- **One page to build on.** Program lists every day of the cycle. Tap a day to edit it in place. Each exercise is one row: sets, reps and weight; More holds the rest. Set progression, deloads, rest and warm-ups once under Lift defaults, and every lift follows them unless you change that lift.
- **Lifts that progress.** Fixed weights, % of 1RM, or free choice. Add weight when every rep is made, or use double progression on a rep range. Weights carry over from your last session and scale when the % changes.
- **Hold on a miss.** Mark an item (a pack march, say) to step up only after you complete it.
- **Real life.** Swap days (rest days too), add a second session, log what you did instead, record rest and recovery, and mark away dates.
- **Cardio by sport.** Run, ruck, walk, swim, bike, row and ski erg. Swims log in metres with pace per 100 m, laps and pool length; bikes show speed; rows and ski ergs show the split per 500 m. Log one effort or interval reps one at a time, and add average heart rate, effort (RPE 1 to 10) and a target heart rate zone to any item.
- **Progress.** Personal bests, estimated 1RM, lift and cardio charts, logged fields, body measurements, sessions per week and a calendar of days trained.
- **Share by link.** Send your program (without your logs) as a link. The person who opens it gets a copy to start from.
- **Looks.** Light, dark or match the phone, six accent colours, and a choice of home-screen icon or your own picture.

## Install on a phone

- **iPhone:** open the link in Safari, tap Share, then Add to Home Screen.
- **Android:** open the link in Chrome, tap the menu, then Install app or Add to Home screen.

It then opens full screen and works offline after the first visit.

## Backups

Everything lives in the browser that opened the page. Clearing site data or moving to a new phone loses it. Use Setup, Save a backup, and keep the file somewhere safe. Restore it from Setup on any device.

## Hosting

The site is static. On GitHub, use Settings, Pages, Deploy from a branch, `main`, folder `/ (root)`.

## Licences

Fonts are self-hosted under the SIL Open Font Licence 1.1:

- GFS Neohellenic, by the Greek Font Society (`fonts/OFL-GFS-Neohellenic.txt`)
- Atkinson Hyperlegible, by the Braille Institute of America (`fonts/OFL-Atkinson-Hyperlegible.txt`)

1RM estimates use the SASR load-to-reps table: 1 rep 100%, 2 reps 95%, 3 reps 90%, 5 reps 85%, 8 reps 80%, 10 reps 75%, 12 reps 70%, 15 reps 65%.

Heart rate zones run in five 10% bands from 50% to 100%. With a resting heart rate they use the Karvonen formula: target = (max − resting) × % + resting. Without one they are % of max. A blank max heart rate is estimated from age as 208 − 0.7 × age (Tanaka, Monahan and Seals, "Age-predicted maximal heart rate revisited", Journal of the American College of Cardiology, 2001, 37(1):153-156).

Rest, deload and warm-up defaults follow the StrongLifts help pages: 3 minutes after a good set and 5 after a missed one, a 10% deload after three missed sessions in a row, and warm-ups from the empty bar in jumps of 10 to 20 kg. Askesis is not connected with StrongLifts.
