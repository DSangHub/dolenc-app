// Friends & Family payments now happen directly on external services.
// Preserve historical records and webhook reconciliation; do not create new Stripe accounts or charges here.
module.exports = (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  return res.status(410).json({ error: 'Direct Friends & Family payments are disabled. Use Venmo Groups for agreed shared expenses or the linked GoFundMe fundraiser.' });
};
