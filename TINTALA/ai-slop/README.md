
# TINTALA — Original AI Baseline

## Purpose

This directory contains the original AI-generated TINTALA implementation preserved before manual system enhancements and UI/UX redesign.

The baseline is maintained for the AI Slop vs. Engineered Design comparison required in Case Study 14.

## Preservation

The original application source, interface files, pricing service, and automated tests are retained separately from the enhanced application.

Private environment files, generated databases, dependencies, and customer-uploaded documents must not be committed with the baseline.

This version is intended for local comparison and testing only. Do not deploy it publicly.

## Selected Feature

Print Job Order Configuration and Automatic Price Calculation.

## Visual Evidence

Original screenshots are stored in the main project's comparison image directory:

- `public/images/comparison/before-desktop.png`
- `public/images/comparison/before-mobile.png`

## Automated Testing

Run the original tests from the main TINTALA project directory:

```bash
node --test ai-slop/test/api.test.js ai-slop/test/pricing.test.js ai-slop/test/qr.test.js
```

Run the equivalent comparative pricing tests:

```bash
node --test test/before-comparison.test.js
```

## Verified Results

Date: December 5, 2026

| Test Suite | Result |
|---|---|
| Original automated tests | 8/8 passed |
| Equivalent comparative pricing tests | 10/10 passed |
| Total test executions passed | 18/18 |
| Failed tests | 0 |

## Source Verification

SHA-256 file hash comparison confirmed that the original and engineered pricing service files are identical.

The original pricing functionality was preserved during system enhancement.

## Database Isolation

The original application creates its database under:

`ai-slop/data/tintala.sqlite`

This generated database must not be committed to the repository.

## Comparison Conclusion

The original implementation passed the selected automated tests.

The enhanced implementation focused on improving interface design, navigation, additional system features, testing coverage, and technical documentation without unnecessarily replacing correct pricing functionality.

See the main project README and Design Comparison page for the complete engineering assessment.
