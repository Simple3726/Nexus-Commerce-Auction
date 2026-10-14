import { useState } from 'react';

export const SellerReviewCard = ({ sellerReview }) => {
  const [rating, setRating] = useState(sellerReview.initialRating || 5);
  const [hoverRating, setHoverRating] = useState(0);
  const [comment, setComment] = useState(sellerReview.initialComment || '');
  const [submitted, setSubmitted] = useState(false);

  const ratingDescriptions = {
    1: '1.0 / 5.0 (Deficient)',
    2: '2.0 / 5.0 (Mediocre)',
    3: '3.0 / 5.0 (Satisfactory)',
    4: '4.0 / 5.0 (Very Good)',
    5: '5.0 / 5.0 (Pristine)',
  };

  const currentDisplayRating = hoverRating || rating;

  const handleSubmit = (e) => {
    e.preventDefault();
    setSubmitted(true);
  };

  return (
    <div className="bg-white border border-line rounded-xl p-6 shadow-xs space-y-4">
      <div className="space-y-1 pb-3 border-b border-line">
        <h3 className="text-base font-bold text-ink">
          Seller Rating & Provenance
        </h3>
        <p className="text-xs text-muted leading-relaxed">
          Rate your experience with <strong className="text-ink">{sellerReview.sellerName}</strong>.
          Unlocks upon delivery or preview submission.
        </p>
      </div>

      {submitted ? (
        <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-lg text-center space-y-2 animate-fadeIn">
          <div className="w-10 h-10 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto">
            <span className="material-symbols-outlined text-xl">check</span>
          </div>
          <h4 className="text-xs font-bold text-emerald-800">
            Rating Recorded Successfully
          </h4>
          <p className="text-[11px] text-emerald-700">
            Thank you for rating {sellerReview.sellerName} ({ratingDescriptions[rating]}). Your review helps ensure marketplace integrity.
          </p>
          <button
            type="button"
            onClick={() => setSubmitted(false)}
            className="text-[11px] font-semibold text-emerald-800 underline hover:no-underline cursor-pointer pt-1"
          >
            Edit your review
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-3">
          {/* Star selector */}
          <div className="flex items-center gap-1.5">
            {[1, 2, 3, 4, 5].map((star) => {
              const isFilled = star <= currentDisplayRating;
              return (
                <button
                  key={star}
                  type="button"
                  onClick={() => setRating(star)}
                  onMouseEnter={() => setHoverRating(star)}
                  onMouseLeave={() => setHoverRating(0)}
                  className="text-brand hover:scale-110 transition-transform focus:outline-none cursor-pointer p-0.5"
                >
                  <span
                    className={`material-symbols-outlined text-2xl ${
                      isFilled ? 'fill-icon text-brand' : 'text-gray-300'
                    }`}
                  >
                    star
                  </span>
                </button>
              );
            })}
            <span className="text-xs font-bold text-ink ml-2">
              {ratingDescriptions[currentDisplayRating]}
            </span>
          </div>

          {/* Comment Box */}
          <div className="space-y-1.5">
            <label
              htmlFor="seller-review"
              className="text-xs font-semibold text-ink block"
            >
              Consignment & Packaging Notes
            </label>
            <textarea
              id="seller-review"
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Share your thoughts on packaging, lot authenticity, and dispatch speed..."
              rows={3}
              className="w-full p-3 text-xs bg-surface border border-line rounded-lg focus:outline-none focus:border-brand focus:ring-1 focus:ring-brand text-ink placeholder:text-muted"
            />
          </div>

          {/* Submit Button */}
          <button
            type="submit"
            className="w-full py-2.5 px-4 bg-brand hover:bg-brand-hover text-white text-xs font-bold rounded-lg transition-colors shadow-xs active:scale-[0.99] flex items-center justify-center gap-2 cursor-pointer"
          >
            <span className="material-symbols-outlined text-base">rate_review</span>
            <span>Submit Rating for Seller</span>
          </button>

          <p className="text-[11px] text-on-surface-variant text-center flex items-center justify-center gap-1">
            <span className="material-symbols-outlined text-xs">fingerprint</span>
            <span>Reviews are cryptographically anchored to your verified trade hash.</span>
          </p>
        </form>
      )}
    </div>
  );
};
