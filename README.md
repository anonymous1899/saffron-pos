# Saffron — Restaurant POS & Billing

A single-location, local point-of-sale application for a restaurant, built with Node.js 26, SQLite, JavaScript, Inter and Lucide. All sample orders are fictional. The 12 menu photos are AI-generated and shared as a sprite sheet.

![Register](register.png)

## Run locally

From saffron-pos, run `npm ci` followed by `npm start`. Open http://127.0.0.1:3280/ in Chrome. The server listens on loopback. Set PORT and DB_PATH to override the defaults.

## Try the sample shift

1. On the first visit, a temporary restaurant opens with three tables occupied. Use **Explore sample restaurant** from the sign-in screen to start another sample session.
2. On Table 04, add a pizza with extra sauce. Adjust draft quantities and add a discount if desired. Select **Send to kitchen**. New items can be sent in separate rounds until payment starts.
3. Open Kitchen. Print a prep ticket if needed. Move each line through cooking, ready and served. Payment and service can occur in either order. The table becomes available after both are complete.
4. Choose Pay. Enter a custom share or divide the remaining bill by the number of guests left to pay. Each share rounds up to the nearest fils and the final payment settles the outstanding balance. Record one payment at a time. Card references must be unique. Use sample references only in the demo.
5. View or reprint receipts in Orders. Use the Paid filter for partial or full refunds. Refunds must match the original payment method and remaining refundable amount. Record the refund after returning funds externally.
6. Finish or void the remaining tickets. Review the shift, record drawer movements, count the till and close it. Print the shift summary and use Reports to download a transaction CSV.

[Tables](tables.png) · [Kitchen](kitchen.png) · [Payment](payment.png) · [Receipt](receipt.png) · [Reports](reports.png) · [Mobile](mobile.png)

## Private register

**Exit demo** discards sample data. Set a manager password, configure the restaurant details and rates, add menu items and open a shift. Private orders remain in saffron.sqlite after restart. Sessions expire after eight hours or restart. Keep the manager password safe. There is no automated password recovery.

Settings lets the manager create, change or disable a cashier login and a kitchen login. Each role has one password. Use separate browser profiles on this computer for simultaneous private sessions. Kitchen sees outstanding preparation lines and refreshes every five seconds. On a stale register warning, reload before re-entering changes.

## Accounting and stock

- Prices are in BHD, stored as integer fils. Cash change is excluded from receipts. Dates use Bahrain time.
- Prices exclude tax. Tax and service default to zero for a private restaurant. The demo's 10% rate is illustrative. On each order discount applies first, then service, then tax on the resulting amount. Restaurant details and rates are copied when the order opens.
- Portions are reserved when added. Removing draft items restores stock. Voiding an unpaid order restores draft and queued portions only. Cooking, ready and served portions remain deducted. Refunds do not restock prepared food.
- The first payment locks the order. Manager-only voids require a reason. Settle partial bills before issuing refunds. Reports separate cash flows by shift from original bill totals before refunds.
- Payment and refund entries are records only. Use a separate terminal for card transactions. Never enter card details. Printing uses the browser print dialog.

## Verification and limitations

Run `npm test` with Chrome installed. Tests use a disposable database and regenerate screenshots. They check role permissions, competition for stock and tables, price rounding, split payments, duplicate references, cash change, refunds across shifts, persistence, print styling, exports and responsive layouts.

This portfolio build is designed for local operation. It does not include card processing, direct receipt printer or cash drawer drivers, fiscal certification, individual staff accounts, ingredient-level stock, or online delivery integrations. Before real-world use, verify receipts and tax treatment with a qualified local adviser, test hardware, and establish access controls, recovery and backup procedures. Keep SQLite files and exports private.
