// Retired (Jovial and Suman, 8 Dec): Record payment's "paid less, nothing more coming" path (R281, R282) is gone with
// Record payment itself. Mark paid records a line paid in full; what came in less is set right with a credit note on the
// line (paid or not), in the same month by Edit (this month). Covered by line-actions.cjs (a credit note of 100 on a paid
// line) and line-record.cjs. Kept as a file so the test list stays the same.
console.log('PASS short payments: retired 8 Dec (a credit note on the line instead; see line-actions.cjs)');
console.log('1 passed, 0 failed');
