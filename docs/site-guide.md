# How the dues site works

This is for presidents, secretaries, and other board members. It does not cover servers, databases, or passwords' technical storage.

## What homeowners do

Each house gets a letter with a private link and a QR code. Whoever has the letter can open it, see every unpaid year, past payments, and where to mail a check. They do not need an account. The address is short enough to type, in groups such as `k7mp-q2n8-xrw4`. Capital letters are fine, and a zero still works if someone types the letter O.

The letter is private. Anyone who has it can see that house's balance. Do not post the link, and do not leave a saved copy of the whole printout where other people can take it.

They can optionally create a login from that page so they can come back without the letter. Nobody has to have a login. A board member who opens a letter while signed in can tie that house to their own login, but only for the home they live in. Remove this house from my login, on the Your dues page, undoes it. The site has no page where someone types an address to look up a neighbor.

If they lose the link, the home page has a See what you owe button where they can type the code from the letter. If they lost the letter too, print them a new one from the house screen.

## Who can do what

Board members and the president can see every house, record checks, generate the year's dues, send email, print bills, archive a login, and restore an archived login. The president's login cannot be archived until the presidency is transferred.

Only the president can:

- promote a resident login to the board
- demote a board member back to a resident login
- transfer the presidency

Secretary, treasurer, and other titles are labels. They do not change what the account can do.

The Members page lists every login with a link to its house.

There is always one president. Transfer presidency moves that role to another person who already has a login. You become a normal board member. The new president can demote you if you are actually leaving the board. Type TRANSFER when the site asks, so it is hard to do by accident.

The new president creates their login from their own letter first. Then you transfer.

## Adding houses and old balances

Add a house with its street address, lot, occupant name, and billing email if you have one. On the house screen, add each past year that was billed and each payment you already received (check, cash, or other). Payments apply to the oldest unpaid year first.

These fields are a starting guess. If the association tracks something else, tell whoever maintains the site before a lot of paper has been typed in.

A house that already has a charge for a year cannot get a second annual charge for that same year.

## The annual mailing

The Annual dues page walks through this in three steps. From November on, pick this year or next year at the top first.

1. **Set the amount.** You can change it until the houses are billed.
2. **Bill every house.** The page says how many houses will be billed and the total. Type the year to confirm. This adds one charge to every house that does not already have one, even houses with no email and no login. A voided charge does not count, so that house gets a new one. If the amount was wrong, press Undo. That works until the first person pays.
3. **Send the letters.** Print one for every house, and email the houses that have a billing email and owe something. Nobody is emailed twice for the same year. If a send stops partway, press the button again to send the rest. You can resend one house from that house's page.

To print, press Print once. That is a single printer job for every house, in address order. Each house starts on its own page. A house with many unpaid years uses extra pages, and the next house still starts on a fresh page. Take the stack, fold, and put them in envelopes.

Payment is by check. Card and bank payments are built but switched off. Whoever maintains the site can switch them on when the association wants them.

## Checks

On the house screen, record the amount, check or cash, the check number, and the date. The amount cannot be more than what the house currently owes. It pays the oldest open year first.

If online payments are ever switched on and one comes in for more than the house owes, for example because two people in the house both paid, the payment is still recorded and the house screen shows how much to refund from Stripe.

If a payment was entered wrong, or a check bounced, press Cancel payment under it and give a reason. The dues it covered are owed again. The entry stays in the list with your name, so the history is complete. Then record the right payment.

Refund an online payment in Stripe, not here. The house page updates by itself. The same happens when a bank takes a payment back.

## Who owes the most

The ledger lists houses with the largest balances first, with how many years are open and the oldest year. Download CSV for a spreadsheet. That file does not contain private links.

Each house has an Account history page to print. It lists every charge, payment, and correction, with dates and who entered them.

## Forgotten passwords

Use Forgot your password on the sign-in page. A link comes by email and works for one hour.

## When a house sells

1. If that person is the president, transfer the presidency first. The site will not archive the president's login until you do.
2. Archive the old login. On Members, switch the accounts list to Archived. Unarchive puts that same email, password, and role back, unless that email or that house already has another active login.
3. Replace the private link. The old letter stops working.
4. Update the occupant name and billing email.
5. Print a new letter for the new owner. Old payments stay on the house.

## The practice site

The practice site has 100 made-up houses, so press anything. House numbers start at 501 so nobody mistakes one for a real neighbor.

Use the Suggestions page there to write down anything that is wrong, missing, or confusing. The board can answer each one Yes, No, or Done. Old answers stay, so you can see when a decision changed. The president can press Start over on the same page to get fresh houses.

## What this site does not do yet

- It does not print sticky address labels. After the letters, labels are still a separate job.
- It does not offer a payment plan. Ask the board if they want a way to let a house pay old dues a bit at a time at 0% interest, instead of going straight to small claims.
- It does not have a bulletin board. Ask the board if they want a simple one-way place for event announcements. It would not be a neighborhood social network.
- It does not import old spreadsheets. Those need their own tool after someone looks at how the old files are actually laid out.
