/* The Godfather ladder from the KothayJabo casting sheet: places added -> role.
   `lockup` is the poster title: a small first line beside the hand, a big second line.
   `line` is the tagline (the app's matching rank line). */
export const ROLES = [
    { id: 'soldier', min: 1,   en: 'Soldier',          bn: 'সৈনিক',          lockup: ['The', 'Soldier'],       line_bn: 'প্রথম খবরটা ফাঁস করে দিয়েছেন।',              line_en: 'Leaked the first tip.' },
    { id: 'luca',    min: 3,   en: 'Luca Brasi',       bn: 'লুকা ব্রাসি',      lockup: ['Luca', 'Brasi'],         line_bn: 'এলাকার ভেতরের খবর এখন এনার কাছ থেকেই আসে।',  line_en: 'The inside word now comes from them.' },
    { id: 'clemenza', min: 5,  en: 'Clemenza',         bn: 'ক্লেমেঞ্জা',        lockup: ['The Cook', 'Clemenza'],  line_bn: 'পাড়ার সব ঠিকানা এনার মুঠোয়।',               line_en: 'Every address in the para is in their pocket.' },
    { id: 'tom',     min: 10,  en: 'Tom Hagen',        bn: 'টম হেগেন',        lockup: ['Tom', 'Hagen'],          line_bn: 'এনাকে না জানিয়ে এলাকায় কোনো দোকান খোলে না।', line_en: 'No shop opens in the area without them knowing.' },
    { id: 'sonny',   min: 20,  en: 'Sonny Corleone',   bn: 'সনি কর্লিওনে',     lockup: ['Sonny', 'Corleone'],     line_bn: 'শহরের পুরো ম্যাপটাই এনার মাথায়।',            line_en: 'The whole city map lives in their head.' },
    { id: 'michael', min: 35,  en: 'Michael Corleone', bn: 'মাইকেল কর্লিওনে',  lockup: ['Michael', 'Corleone'],   line_bn: 'শহর এনার কাছে ঋণী।',                       line_en: 'The city owes them one.' },
    { id: 'vito',    min: 60,  en: 'Vito Corleone',    bn: 'ভিটো কর্লিওনে',    lockup: ['Vito', 'Corleone'],      line_bn: 'এনার চেয়ে বেশি কেউ জানে না। কেউ না।',        line_en: 'Nobody knows more. Nobody.' },
    { id: 'don',     min: 100, en: 'Don of Dons',      bn: 'ডন অফ ডনস',       lockup: ['The', 'Don of Dons'],    line_bn: 'এনার চেয়ে বেশি কেউ জানে না। কেউ না।',        line_en: 'Nobody knows more. Nobody.' },
];
