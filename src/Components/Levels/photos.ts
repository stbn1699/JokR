/**
 * Photos Unsplash des décors : plusieurs par monde, le joueur passe de l'une à l'autre avec les flèches du crédit.
 * Clé : le fichier du décor (worlds.ts pour les niveaux, "hiver/…" pour la saison) ; la première photo est celle
 * affichée par défaut. Chaque photo : [image sur images.unsplash.com, photographe, identifiant de la page Unsplash].
 * Pour en ajouter une : sur sa page Unsplash, l'identifiant est la fin de l'adresse (après le dernier tiret) et
 * l'image est l'adresse de la grande image (photo-…).
 */

import type {Photo} from "./PhotoBackdrop.tsx";

type Entry = [image: string, author: string, id: string];

const LIST: Record<string, Entry[]> = {
    // ---------- carte des niveaux
    "01-plaine": [
        ["photo-1431683535750-2b9b2371efb7", "Pär Pärsson", "ywMwEYTlObQ"],
        ["photo-1722553158864-234aea324575", "Michał Robak", "6WcHxmomR1c"],
        ["photo-1722553158726-906b1b504b3d", "Michał Robak", "S4NCBmvh3ck"],
    ],
    "02-foret": [
        ["photo-1792919671283-999489488218", "Robert Mertl", "bQqBuKhyOMI"],
    ],
    "03-riviere": [
        ["photo-1506355683710-bd071c0a5828", "Martin Sanchez", "ycG0A6DlvOk"],
        ["photo-1786268380257-df1cb0c3cb52", "Christopher Politano", "qOpoh-rtHOk"],
    ],
    "04-cote": [
        ["photo-1507187632231-5beb21a654a2", "Dan Freeman", "wAn4RfmXtxU"],
    ],
    "05-marais": [
        ["photo-1705370560728-e605cbac888f", "tonny huang", "R1gh9k1nx8s"],
        ["photo-1691171861477-2e3737b5b336", "Logan Hughes", "an1l2BFVphA"],
        ["photo-1664965414220-9a09aeeb414d", "Yves Moret", "MuDc3h5RQd8"],
        ["photo-1664965413714-9097977edf1d", "Yves Moret", "QUvkv0GSgCs"],
        ["photo-1664965416276-53a8a8d9f92e", "Yves Moret", "PsdJHuXgQhI"],
    ],
    "06-savane": [
        ["photo-1790886319889-a93c9aa84b52", "Smilyan Pavlov", "YIc2A9oNMLM"],
        ["photo-1633504562125-0e2110825363", "Valeria Hutter", "PPerO0BgtpY"],
        ["photo-1772734446447-3c850b026f4f", "Bill Russell", "wE-b6CUmo6Q"],
        ["photo-1793720739474-578281d8d438", "Kylan Wekesa", "uAbaBeeGj40"],
        ["photo-1784863792516-daf94b0c854b", "Luyi He", "voSGJIw05Uo"],
        ["photo-1766409874004-f4f59c93208b", "Omar", "R7hcPS1HqEE"],
    ],
    "07-desert": [
        ["photo-1639402479478-f5e7881c0ccc", "Andrew Svk", "0s9oD70F-l4"],
        ["photo-1617374128851-c84e37dc9f37", "Emma Van Sant", "GkIGSLW04Nc"],
        ["photo-1611522135886-a632d94ff6ae", "Dylan Jenkinson", "NZy-F0JNbXc"],
        ["photo-1679978677453-9452668cb867", "Zetong Li", "HEf0fKgJA1Q"],
        ["photo-1705034598432-1694e203cdf3", "Vlad D", "Ag9cWC8-eY8"],
        ["photo-1520440718111-45fe694b330a", "Juliana Malta", "QmEos0q08TM"],
    ],
    "08-canyon": [
        ["photo-1615551043360-33de8b5f410c", "Omer Nezih Gerek", "ZZnH4GOzDgc"],
        ["photo-1509316785289-025f5b846b35", "Ganapathy Kumar", "L75D18aVal8"],
        ["photo-1765252778399-005e7dc7cc49", "Steve Gribble", "AmYCD-vXkIU"],
        ["photo-1763793928600-18c9015a8a31", "Samuel Quek", "Bwy5o_Nu9dI"],
        ["photo-1534868489953-ef37c20abb25", "Leon JL", "_0aOFIW34rw"],
        ["photo-1535044243240-144dc3ae56a5", "Jennifer Rogalla", "HleqO6kuL9c"],
    ],
    "09-montagne": [
        ["photo-1767034553714-3d877cb003d0", "Marek Piwnicki", "tFurzPel6Y4"],
        ["photo-1777922167646-9c17c248dab7", "Christopher Politano", "IlxrZ_YFmGs"],
        ["photo-1722553160506-77e0b82ef5cd", "Michał Robak", "A_kxV5GiK7s"],
        ["photo-1780269703677-7039054eb4a2", "William Dmytrow", "IyU0ShSHDmU"],
        ["photo-1636619303119-14b498b1c82b", "Alexandra Smielova", "VjLPcdDZxnM"],
    ],
    "10-banquise": [
        ["photo-1494564605686-2e931f77a8e2", "Jeremy Bishop", "h7bQ8VEZtws"],
        ["photo-1791017384783-bdeb5cdd6da4", "Jo Sorgenfri", "C_OTjX-X9Zw"],
        ["photo-1536926219478-b81cb954657e", "Annie Spratt", "XWuWW0AZPTU"],
        ["photo-1791017384198-031b61b21a8e", "Jo Sorgenfri", "A8JCMsHv0tk"],
        ["photo-1535752385016-16aa049b6a8d", "henrique setim", "XuD9vHw6yeY"],
    ],
    "11-aurores": [
        ["photo-1531366936337-7c912a4589a7", "Lightscape", "LtnPejWDSAY"],
        ["photo-1768813282031-2aec62eee8b7", "Niklas Jonasson", "ZPbfvIN4NXs"],
        ["photo-1475518845976-0fd87b7e4e5d", "v2osk", "Ovn1hyBge38"],
        ["photo-1517928260182-5688aead3066", "v2osk", "WNS__aBJjl4"],
        ["photo-1605286700104-15889419f60b", "Jon Anders Dalan", "DmA484UHAzw"],
        ["photo-1609528911883-fc7e0ee63c51", "Federico Di Dio photography", "JWHSIG1kM2c"],
    ],
    "12-cerisiers": [
        ["photo-1647290577730-dae14eb60a68", "J. Balla Photography", "YOi3_KH71yI"],
        ["photo-1647290576542-5f6d63bcc028", "J. Balla Photography", "9vylUO0QlbI"],
        ["photo-1713116075601-ef58c2ae91d3", "Pascal Bullan", "6wYaRdgt4oM"],
        ["photo-1656508731715-711d60d707e5", "Christiana Kamprogianni", "AIuXyk8zhGU"],
        ["photo-1792821809568-426711716ac5", "Rittik", "v8G7f9HFmuk"],
    ],
    "13-jungle": [
        ["photo-1783770006240-6b1f950eac39", "Onofre Quezada", "MA9sLbbIE3g"],
        ["photo-1432298026442-0eabd0a98870", "Hans Eiskonen", "-RQ8tGcn2EY"],
        ["photo-1783142981221-c7993bb23c06", "Veer Mickey Shah", "0UZvzlukzfM"],
        ["photo-1674195649562-e44f30388acf", "David Clode", "J3u2G8dgNb4"],
        ["photo-1534366254013-c4f3d48960e8", "Lisa Kessler", "10TyP74oIqY"],
    ],
    "14-abysses": [
        ["photo-1609079332148-ce057e967197", "Marcos Paulo Prado", "588l4wraJQo"],
        ["photo-1530053969600-caed2596d242", "Cristian Palmer", "XexawgzYOBc"],
        ["photo-1604599340287-2042e85a3802", "Jonathan Borba", "3o5oUjrD90w"],
        ["photo-1551244072-5d12893278ab", "Marek Okon", "tWWCqIMiUmg"],
        ["photo-1549074862-6173e20d02a8", "Sarah Lee", "QURU8IY-RaI"],
        ["photo-1502726299822-6f583f972e02", "Yannis Papanastasopoulos", "U6dnImauDAE"],
    ],
    "15-cristaux": [
        ["photo-1654216937627-11728b27bed3", "Luiza Carvalho", "62HBbpMA6OM"],
        ["photo-1609216970378-ce61cd74a187", "Calvin Chai", "-Of-1FQHiA4"],
        ["photo-1691723576318-90ad87e5842d", "Jaden Noodle", "fGMtykSqnDs"],
        ["photo-1550007436-ba84ff7bcb54", "Irina Iacob", "NyapZuexFaQ"],
    ],
    "16-volcan": [
        ["photo-1619266465172-02a857c3556d", "Tetiana GRY", "80x3QULJDN4"],
        ["photo-1580250642511-1660fe42ad58", "Alain Bonnardeaux", "tLxGw_ITs7k"],
        ["photo-1516537219851-920e2670c6e3", "Marc Szeglat", "VbP9v1rh-sc"],
        ["photo-1617191979724-f755c6d83e01", "Ása Steinarsdóttir", "_xmAPHUXXiU"],
        ["photo-1518457607834-6e8d80c183c5", "Marc Szeglat", "Aduh0KXCI1w"],
    ],
    "17-cite-perdue": [
        ["photo-1769565979248-3fd0135049c1", "Timothy Cohen", "USR0DSFxz6c"],
        ["photo-1774961765213-5ff8984f6dbd", "Laszlo Oveges", "NUZZCvfP03Y"],
        ["photo-1779678300273-6bbbd67493f4", "Ahmet Yüksek", "I3q9YBGsGB0"],
        ["photo-1765087909892-7b1d783c520d", "Angel Maldonado", "WXu2sqKP0RU"],
        ["photo-1513733582371-0adb4dac50f6", "Raph Howald", "GSCtoEEqntQ"],
        ["photo-1779332844354-91e4bae4ca8c", "Ahmet Yüksek", "WgD2gs93tFs"],
    ],
    "18-iles-celestes": [
        ["photo-1571599711343-1023784dd0bc", "Fabrizio Conti", "zbzD6fhTugQ"],
        ["photo-1506905925346-21bda4d32df4", "Sam Ferrara", "1527pjeb6jg"],
        ["photo-1515253749616-f279444344a4", "Sam Ferrara", "Nk5KAUgTpj4"],
        ["photo-1589551141754-f4673b8904a4", "Mitsuo Komoriya", "w8U-DUDAv40"],
        ["photo-1644767619897-2bace1bb3e38", "Morgane Le Breton", "33odGympxbY"],
        ["photo-1578050048466-a9c194d4e3d6", "Thimo Pedersen", "BxEgi-70FQk"],
    ],
    "19-orage": [
        ["photo-1537210249814-b9a10a161ae4", "Felix Mittermeier", "L4-16dmZ-1c"],
        ["photo-1763568972598-02eeb63efce1", "Justin Wolff", "HhV8vUbxJdM"],
        ["photo-1500674425229-f692875b0ab7", "Johannes Plenio", "E-Zuyev2XWo"],
        ["photo-1594760467013-64ac2b80b7d3", "Johannes Plenio", "ESL1rIs9j48"],
        ["photo-1621483092616-780665772d83", "chutipon Pattanatitinon", "LG8Mt7f7lXQ"],
        ["photo-1585074245728-eedb0cc44a66", "Micah Tindell", "AdOeV-qlAs4"],
    ],
    "20-cosmos": [
        ["photo-1763227676675-36ba34c26545", "Steve Busch", "OZrnSqISLJ0"],
        ["photo-1516331138075-f3adc1e149cd", "Alexander Andrews", "eNoeWZkO7Zc"],
        ["photo-1772672869101-7abc3637fb7e", "Scott Lord", "tQLIYGBQkh8"],
        ["photo-1529307482987-d09357b12fb3", "Andy Holmes", "BIdxEi7cWLM"],
        ["photo-1766329710745-21f110fa2d62", "Steve Busch", "9r8PNpVhzcg"],
        ["photo-1770067139926-aec4f8eb9aa2", "Mathieu Coquerille", "BbYtd1lQiCE"],
    ],

    // ---------- saison d'hiver (00 : la page du passe de saison)
    "hiver/00-nuit": [
        ["photo-1678054055852-0f9d40a24dab", "Feruz Ibadullaev", "5SG4dICFJ7Y"],
        ["photo-1776155886589-0c4a295a83ae", "Tim Oun", "x2lSUADXQiU"],
        ["photo-1765476608471-c30c09564def", "Marek Piwnicki", "SumjjLhysZM"],
        ["photo-1764366795867-a0e7fcbf791e", "Marek Piwnicki", "ktllNfb9cBs"],
    ],
    "hiver/01-premiers-flocons": [
        ["photo-1763906478849-34af6bbb5e0e", "Alexandra", "ljgXKpUugqw"],
        ["photo-1581757167469-1cc867c152a6", "Philippe Schrettenbrunner", "DguUuwOtPPg"],
        ["photo-1524434683746-a8beb4eb4079", "Stephan Seeber", "-5Rez2lul3g"],
        ["photo-1772795050823-53bb6c06174b", "Ivan Stepanov", "Vr_OESFUXXk"],
        ["photo-1718009928664-b3697e86d835", "Wolfgang Hasselmann", "cci0LhmrdBI"],
        ["photo-1518627675569-e9d4fb90cdb5", "Yang", "uYHYGgvkz_Y"],
    ],
    "hiver/02-foret-enneigee": [
        ["photo-1764617755316-ffb5ff87c2d7", "Kevin Mueller", "GulQlC2BJVc"],
        ["photo-1668471793679-9fff186ecb3b", "Natalia Gusakova", "ZBXpJ2SP8Og"],
        ["photo-1767789067007-d1188a0aaab6", "Artur Opala", "JlFrUzus7ZE"],
        ["photo-1612557045701-30738f5c3b61", "Mateusz Butkiewicz", "oLUPLU97E6Q"],
        ["photo-1612862053159-7013a580ccfe", "Alex Turcu", "Cfx6_elsigc"],
        ["photo-1642103360099-0eb2e01d9209", "iuliu illes", "a5J8VJgt6oo"],
    ],
    "hiver/03-lac-gele": [
        ["photo-1514413534171-6914647601ea", "Michael Chupik", "2HHUOHU_fBE"],
        ["photo-1777813317629-6874ec3f6a26", "Timothy Cohen", "Ith060c4Ms4"],
        ["photo-1735835042917-2f53fd2d0465", "Ale", "WLpOmI14XPA"],
        ["photo-1558737429-fcfe14025e9c", "Scott Osborn", "memHDKU26nQ"],
    ],
    "hiver/04-col-venteux": [
        ["photo-1516914589923-f105f1535f88", "Alessio Soggetti", "IuSemNxGS88"],
        ["photo-1516660145674-d0cfd0f1db26", "Alessio Soggetti", "wRuZ-Nbl6mo"],
        ["photo-1642366191037-fa8049dab875", "Jonas Umbach", "4EAdd_np8zE"],
        ["photo-1732723313375-96d76a006ed4", "iuliu illes", "R8_y8pSf-bg"],
        ["photo-1783546653347-643e5040f36b", "Pablo Fernández", "FbKy-k9v3OM"],
    ],
    "hiver/05-banquise": [
        ["photo-1778513811598-6ac88ef5cdc4", "Dave Meckler", "0ltzud5qqYc"],
        ["photo-1791017383630-e8ec5523efc8", "Jo Sorgenfri", "sZGU79EUxn0"],
        ["photo-1791017384209-c88c3bd15090", "Jo Sorgenfri", "JUO1xOcRDLw"],
        ["photo-1779583703390-3ae95b8cef8d", "Dave Meckler", "Yo3jBaezUNU"],
        ["photo-1536926272468-cbd90ef4c553", "Annie Spratt", "Vsg5L7spmf0"],
        ["photo-1473654729523-203e25dfda10", "Emma Francis", "vpHCfunwDrQ"],
    ],
    "hiver/06-grotte-de-glace": [
        ["photo-1517094629229-f5e0c2f88440", "Paxson Woelber", "kxzt252wB_A"],
        ["photo-1766297230651-052dbe267b26", "Zichong Xu", "ZKEf0eq6oek"],
        ["photo-1779134256044-c2d03b45e817", "Jeromey Balderrama", "rmFu1RUHCB0"],
        ["photo-1577729182857-5202978ad76c", "Jonatan Pie", "GOz8kY2bMO8"],
        ["photo-1593344352545-ffb4a9512528", "Birger Strahl", "ofWPYKkW1vw"],
        ["photo-1525624160868-97095e12e633", "Jonatan Pie", "eB9LApAsDJA"],
    ],
    "hiver/07-blizzard": [
        ["photo-1787244473791-6aa1efa48b5f", "Da-shika", "VyinI8Apc-0"],
        ["photo-1761670998814-6bfb50566778", "konrad dobosz", "Znbzcb3aUWc"],
        ["photo-1571952388648-2d941e34485a", "Annie Nyle", "HOxKiWH-2dI"],
        ["photo-1786223153999-6fc5c4f7207d", "Kristen Cosner", "NDdqin8KJDQ"],
        ["photo-1542601098-8fc114e148e2", "Aditya Vyas", "PzhmEp_aDU4"],
    ],
    "hiver/08-glacier": [
        ["photo-1550695319-209e0e343dc9", "Dominik Van Opdenbosch", "PtthxYbhYao"],
        ["photo-1623501942254-5b629c686045", "Sophia Simoes", "WDbJNWeKvUo"],
        ["photo-1493329025335-18542a61595f", "Cassie Matias", "VSGEH7tKiUg"],
        ["photo-1770917279526-48e205f8ec9a", "Jimmy Liu", "hbMAm2qeWWo"],
        ["photo-1533420896084-06d2bce5365f", "Joyce Hankins", "OwOyvyqT1vg"],
    ],
    "hiver/09-aurores": [
        ["photo-1491466424936-e304919aada7", "Jonatan Pie", "3l3RwQdHRHg"],
        ["photo-1759675739458-6e5a4a60a117", "Jonny Gios", "2vVhfhbj5-s"],
        ["photo-1483347756197-71ef80e95f73", "Vincent Guth", "62V7ntlKgL8"],
        ["photo-1504858700536-882c978a3464", "Jonatan Pie", "e2MnKlEFcTg"],
        ["photo-1776854589925-333287b6d90f", "Zuzana Brillo", "dmOtGUEUqMk"],
    ],
    "hiver/10-sommet-gele": [
        ["photo-1646764065835-917bed6cc0b8", "Vincent Etter", "68dH84kY8-0"],
        ["photo-1715604723676-7e7fb8607478", "Oleg Demakov", "9MZDsGuFjD4"],
        ["photo-1549472579-e133f59d8b23", "Lucian", "qxO2PBn7eKU"],
        ["photo-1548404728-99351cd30491", "Maxime Gilbert", "xlhr4hBxZIM"],
        ["photo-1558883493-8b86ff880fec", "Damian Markutt", "vaG8rOJLDHo"],
        ["photo-1764957078546-35495d3d2cbb", "David Becker", "8Lp_S_0vfcA"],
    ],
};

export const PHOTOS: Record<string, Photo[]> = Object.fromEntries(Object.entries(LIST).map(([key, entries]) =>
    [key, entries.map(([image, author, id]) => ({image, author, page: `https://unsplash.com/fr/photos/${id}`}))]));
