# Pick order

For when you have to draw winners or a running order from a list of names, and want other people to be able to check it.

Live: https://bypasshubpremium.github.io/pick-order/

## How to use it

1. Type or paste the names, one per line. Each line is one chance, so a name on two lines has two.
2. Say how many to pick, or leave that empty to put everyone in order.
3. Press Draw. You get the result and a code such as `K7QM-2F9D-XH4R`.
4. Publish the code together with the list. "Copy record" copies both, with the result.

To check a draw, paste the same list, type the same code and press Draw.

Typing order, extra spaces and empty lines do not matter. Capital letters in names do matter. In the code only letters and digits count, so case, spaces and dashes can differ.

Everything happens in your browser. Names are not sent or saved.

## What the code proves, and what it does not

The same list and code always give the same result. So a published result can be checked against its list and code.

It does not prove that the organiser used the first code they got. They could have drawn again and again until they liked the result, and published only that one.

To rule that out, agree before the draw on a public number that nobody can know or control yet, for example the next result of a named lottery. Say which number, from which source, and publish the list before it exists. Then type that number in the Code box. The organiser no longer has anything to choose.

## How the result is worked out (version 1)

Anyone can write their own checker from this.

1. Split the list into lines. Normalise each to Unicode NFC, turn every run of white space into one space, trim it, and drop empty lines. Sort by UTF-16 code units (the default order of JavaScript's `sort`).
2. Make the seed from the code: normalise to NFKC, convert to upper case, and keep only letters and digits.
3. `key = SHA-256("pick-order v1\n" + seed + "\n" + names joined with "\n")`, as UTF-8.
4. Block number `n` (from 0) is `SHA-256(key + n as 4 bytes, big end first)`. Read each block as eight 32-bit numbers, big end first, block after block.
5. To get a number below `m`, take the next 32-bit number. If it is not below the largest multiple of `m` that fits in 2^32, throw it away and take another. Otherwise use its remainder after division by `m`.
6. Shuffle from the end: for `i` from the last position down to 1, get `j` below `i + 1` and swap entries `i` and `j`. The first names in the shuffled list are the winners.

The list fingerprint is the first 16 hex digits of `SHA-256(names joined with "\n")`.

A random code is 12 characters from `23456789ABCDEFGHJKMNPQRSTUVWXYZ`, taken from the browser's `crypto.getRandomValues`.

## Running it

It is plain HTML, CSS and JavaScript modules, with nothing to install or build. Serve the folder with any static web server, for example `python -m http.server`, and open it on `localhost` or over https. Browsers only offer the SHA-256 function on those.

## Tests

With Node 20 or newer:

```
npm test
```

## What it does not do

- It cannot stop an organiser from redrawing, as explained above. Agreeing on a future number can.
- It does not check who is on the list, or that the list is complete and honest. People should check that their own name is there.
- It does not notice that "Ada" and "ada" might be the same person.
- Up to 100,000 lines of up to 200 characters each. Only the first 1,000 results are shown on screen; the record has them all.
- It keeps no history. Copy the record before you close the page.
- It is not meant for gambling or anything where a certified draw is required by law.
