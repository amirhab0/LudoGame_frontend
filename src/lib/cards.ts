export type CardTargetKind = "none" | "player" | "square";

export interface CardDefinition {
  id: string;
  name: string;
  description: string;
  targets: CardTargetKind;
}

/** Persian card catalogue (FRONTEND_AGENT_GUIDE.md §1 card list). */
export const CARDS: Record<string, CardDefinition> = {
  extra_dice: {
    id: "extra_dice",
    name: "تاس اضافه",
    description: "در نوبت بعدی به جای یک تاس، دو تاس بریز.",
    targets: "none",
  },
  reverse_direction: {
    id: "reverse_direction",
    name: "تغییر جهت",
    description: "برای یک حرکت، مهره‌هایت به عقب حرکت می‌کنند.",
    targets: "none",
  },
  blockade: {
    id: "blockade",
    name: "محاصره",
    description: "یک حریف انتخابی در نوبت بعدی‌اش نمی‌تواند حرکت کند.",
    targets: "player",
  },
  safe_passage: {
    id: "safe_passage",
    name: "عبور امن",
    description: "مهره‌ات در حرکت بعدی قابل زدن نیست.",
    targets: "none",
  },
  reverse_gear: {
    id: "reverse_gear",
    name: "دنده‌عقب اجباری",
    description:
      "برای ۲ نوبت، تاس به جای جلو، مهره را به عقب می‌برد؛ اگر به خانه شروع برسد یا از آن رد شود حرکت می‌سوزد.",
    targets: "none",
  },
  friction_zero: {
    id: "friction_zero",
    name: "زمین لیز است",
    description: "برای ۱ نوبت، هر مهره‌ای که حرکت کند در پایان ۲ خانه اضافه سُر می‌خورد.",
    targets: "none",
  },
  reverse_dice: {
    id: "reverse_dice",
    name: "تاس معکوس",
    description: "برای ۳ نوبت، مقدار تاس‌ها وارونه می‌شود: ۱↔۶، ۲↔۵، ۳↔۴.",
    targets: "none",
  },
  cursed_six: {
    id: "cursed_six",
    name: "انفجار ۶",
    description:
      "برای ۲ نوبت، آوردن ۶ تاس اضافه نمی‌دهد و جلوترین مهره روی صفحه را منفجر و به بیس برمی‌گرداند.",
    targets: "none",
  },
  freaky_friday: {
    id: "freaky_friday",
    name: "جابه‌جایی ارواح",
    description: "جای دورترین مهره‌ات با جلوترین مهره حریف انتخابی عوض می‌شود.",
    targets: "player",
  },
  black_hole: {
    id: "black_hole",
    name: "سیاه‌چاله",
    description:
      "یک خانه تصادفی سیاه‌چاله می‌شود؛ مهره‌های اطراف به سمتش کشیده می‌شوند و افتادن روی آن به بیس است.",
    targets: "none",
  },
  magnetic_repulsion: {
    id: "magnetic_repulsion",
    name: "آهنربای معکوس",
    description:
      "اگر مهره‌ات ۱–۲ خانه پشت مهره حریف باشد، مهره حریف ۴ خانه جلو پرتاب می‌شود؛ وگرنه مهره خودت ۴ خانه عقب رانده می‌شود.",
    targets: "player",
  },
  landmine_placement: {
    id: "landmine_placement",
    name: "میدان مین",
    description:
      "۳ خانه تصادفی به‌صورت مخفی مین‌گذاری می‌شود؛ اولین مهره‌ای که روی مین برود به بیس برمی‌گردد.",
    targets: "none",
  },
  roadblock: {
    id: "roadblock",
    name: "دیوار بتنی",
    description:
      "یک دیوار روی خانه انتخابی (۰ تا ۵۱ مسیر مشترک) می‌گذاری؛ عبور ممکن نیست تا کسی دقیقاً رویش فرود بیاید و آن را خراب کند.",
    targets: "square",
  },
  bouncing_wall: {
    id: "bouncing_wall",
    name: "پرتگاه رفت‌وبرگشت",
    description:
      "اگر مهره‌ات نتواند دقیقاً وارد ستون خانه شود، به جای برگشتن به خانه شروع پرتاب می‌شود.",
    targets: "none",
  },
  tether_chain: {
    id: "tether_chain",
    name: "سندروم دوقلوها",
    description:
      "دو مهره تصادفی از دو بازیکن به هم زنجیر می‌شوند؛ با حرکت یکی، دیگری هم همان مقدار جابه‌جا می‌شود و با مرگ یکی، دیگری هم می‌میرد.",
    targets: "none",
  },
  parasite: {
    id: "parasite",
    name: "انگل",
    description:
      "برای حرکت بعدی مسلح می‌شوی: اگر روی مهره حریف هدف بنشینی، به جای زدن سوارش می‌شوی؛ با تاس فرد میزبان پیاده می‌شوی.",
    targets: "player",
  },
  toll_booth: {
    id: "toll_booth",
    name: "مالیات حرکتی",
    description:
      "یک عوارض یک‌بارمصرف روی مهره‌هایت فعال می‌کند؛ اولین حریفی که از کنارت عبور کند تاس بعدی‌اش نصف می‌شود.",
    targets: "none",
  },
  shared_roll: {
    id: "shared_roll",
    name: "تاس اشتراکی",
    description: "برای یک دور، اولین تاس ریخته‌شده برای همه بازیکنان فعال اعمال می‌شود.",
    targets: "none",
  },
  dice_lock: {
    id: "dice_lock",
    name: "قفل تاس",
    description: "تا ۳ نوبت، هر کس عدد ۴ بیاورد نوبتش بدون حرکت رد می‌شود.",
    targets: "none",
  },
  sudden_death: {
    id: "sudden_death",
    name: "آخرین بازمانده",
    description:
      "شمارش ۳ نوبت فعال می‌شود؛ اگر تا پایان آن کسی مهره‌ای نزند، جلوترین مهره هر بازیکن به بیس برمی‌گردد.",
    targets: "none",
  },
};

export const CARD_TARGET_LABELS: Record<CardTargetKind, string> = {
  none: "بدون هدف",
  player: "انتخاب حریف",
  square: "انتخاب خانه روی صفحه",
};

export const CARD_TARGET_SHORT: Record<CardTargetKind, string> = {
  none: "ساده",
  player: "حریف",
  square: "خانه",
};

export function cardInfo(cardId: string): CardDefinition {
  return (
    CARDS[cardId] ?? {
      id: cardId,
      name: cardId,
      description: "توضیحی برای این کارت ثبت نشده است.",
      targets: "none",
    }
  );
}
