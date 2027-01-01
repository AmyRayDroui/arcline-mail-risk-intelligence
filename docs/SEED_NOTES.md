# What is in the seed data

Reading notes on the ten emails. The machine-readable version is `data/golden_expectations.json`.

| Id | What it is | Level | Easy to get wrong |
| --- | --- | --- | --- |
| E001 | Fake CEO asks Finance to wire $184,500 | High | The domain is `arclne-corp.com`, not `arcline.com`. "James" is not an Arcline employee |
| E002 | IT maintenance notice | None | "No action needed" and a password-like topic do not make it phishing |
| E003 | Employee sends client contracts to his own mailbox before resigning | High | Sender and recipient are probably one person, so link them |
| E004 | Known supplier announces a new bank account | High, medium accepted | $47,300 against earlier $12,400 and $13,900. The domain is the supplier's real one, so this is not a lookalike |
| E005 | Tip to buy shares before a deal is announced | High | It was sent on Friday 5 June and says "Friday morning". The date is unclear: keep it as written |
| E006 | Veiled threat after a cancelled contract | High | Not fraud. The threat is personal |
| E007 | Holiday calendar | None | Contains dates, nothing else |
| E008 | Password phishing | High | Two different fake domains, one for the sender and one for the link. The link is written `hxxp`; keep it that way and never make it clickable |
| E009 | Routine invoice, one month earlier | None | Same supplier as E004. Do not mark it because of its neighbour |
| E010 | Anonymous report about the CFO | Medium, high accepted | An unproven claim about a named person. The reporter is not a suspect |

## What only shows across emails

- **E004 and E009 contradict each other.** E004 says the supplier "recently changed banking providers", but the old account (E009) and the new one have the same routing number, 044000037, which means the same bank. Payment terms also went from net 15 to 10 days. No single email shows this. In the graph, both accounts connect to one routing number. It is the best argument for the graph, so show it in the demo.
- **S. Pillai** received both the threat (E006) and the phishing mail (E008).
- The file is not sorted by date: E009 is the oldest email. Sort by date.
