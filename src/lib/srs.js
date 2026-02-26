function calculateNextReview(card, quality) {
  let { ease_factor, interval, repetitions } = card;

  if (quality >= 3) {
    if (repetitions === 0) {
      interval = 1;
    } else if (repetitions === 1) {
      interval = 6;
    } else {
      interval = Math.round(interval * ease_factor);
    }
    repetitions += 1;
  } else {
    repetitions = 0;
    interval = 1;
  }

  ease_factor = ease_factor + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02));

  if (ease_factor < 1.3) {
    ease_factor = 1.3;
  }

  const next_review = Math.floor(Date.now() / 1000) + (interval * 86400);

  return {
    ease_factor,
    interval,
    repetitions,
    next_review
  };
}

module.exports = { calculateNextReview };
