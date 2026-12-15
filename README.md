# Paisa Calculator

Loan EMI (home, vehicle, personal) and savings calculators (SIP, lumpsum,
FD, RD) that run in the browser. Part of
[Jugaad Box](https://github.com/santoshkrsah/Jugaad-Box).

- `index.html` holds the page and styles, `paisa.js` the maths and the chart.
- EMI uses the standard reducing-balance formula. SIP money goes in at the start of
  each month. FD and RD interest is added every quarter, as most Indian banks do.
- Each loan type (starting values, slider ends, its own fields, whether flat rate
  and prepayment apply) is in `LOANS`. Slider ranges are in `FIELDS`,
  prepayment fields in `PREPAY`. A flat rate is also shown as the reducing rate
  with the same EMI.
- The last values are kept in the browser (`localStorage` key `paisa`).
- The dark/light button and footer come from `../theme.js` in the Jugaad Box repo.
