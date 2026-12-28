/** Phone numbers said aloud become digits, other numbers stay as said (lib/spoken-digits.ts).   npx tsx scripts/test-spoken-digits.ts */
import { spokenDigits } from "../lib/spoken-digits";

let fails = 0, total = 0;
const eq = (said: string, want: string) => { total++; const got = spokenDigits(said); if (got !== want) { fails++; console.log(`  ✗ ${said}\n      got:  ${got}\n      want: ${want}`); } };
const same = (s: string) => eq(s, s);

// What Chrome really wrote (2026-12-28; it missed one of three fives: we must not invent it)
eq("والد کا نام احمد ہے فون نمبر سفر تین صفر صفر پانچ پانچ ایک دو تین چار", "والد کا نام احمد ہے فون نمبر 0300551234");
eq("فون نمبر صفر تین صفر صفر پانچ پانچ پانچ ایک دو تین چار ہے", "فون نمبر 03005551234 ہے");
eq("زیرو تھری ڈبل زیرو ٹرپل فائیو ون ٹو تھری فور", "03005551234");
eq("نمبر صفر تین سو پچپن پچپن ایک دو تین", "نمبر 03005555123");
eq("۰۳۰۰ ۵۵۵ ۱۲۳۴", "0300 555 1234");
eq("0300 پانچ پانچ پانچ ایک دو تین چار", "03005551234");
eq("number zero three double zero triple five one two three four.", "number 03005551234.");
eq("Zero three hundred, fifty five fifty one twenty three four", "03005551234");
eq("oh three oh oh five five five one two three four", "03005551234");
eq("sifar teen sifar sifar panch panch panch ek do teen char", "03005551234");
eq("صفر تین صفر", "030"); // while the parent is still speaking
// Not phone numbers
same("میری بیٹی تین دن پہلے پیدا ہوئی");
same("بیس پچیس دن پہلے");
same("دو بچے ہیں، ایک بیٹا اور ایک بیٹی");
same("born on the tenth of December, two weeks ago, one of two sons");
same("Our number is 0300 555 1234, born 10 12 2026");
same("لمبا سفر تین دن کا تھا");
same("no one or two do");
same("");
console.log(`Spoken phone numbers: ${total - fails}/${total}`);
process.exit(fails ? 1 : 0);
