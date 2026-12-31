import { expect, it } from "vitest";
import { roman } from "@/lib/roman";
it.each([["मेरी बोतल कहां है?", "meri bottle kahan hai?"], ["चाबी", "chabi"], ["चश्मा", "chashma"], ["बटुआ", "batua"], ["कमरा", "kamra"], ["बोतलें", "botlen"], ["कपड़े", "kapde"], ["मेज़ पर।", "mez par."], ["लैपटॉप के पास", "laptop ke pas"], ["तौलिया", "tauliya"], ["घर", "ghar"], ["फ़ोन", "phone"], ["फोन", "phone"], ["Bedroom में 2 तकिये", "Bedroom mein 2 takiye"], ["where is my key?", "where is my key?"]])("%s -> %s", (hi, en) => expect(roman(hi)).toBe(en));
it("leaves no Hindi script behind", () => expect(roman("ज़ंजीर, ऊँचाई, दुःख, ऋण, १२३ और ढूँढ़ना, ज्ञान।")).not.toMatch(/[\u0900-\u097f]/));
