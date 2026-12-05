
/* ==========================================
   TINTALA — CUSTOMER REGISTRATION
========================================== */

(() => {

    'use strict';

    const form =
        document.querySelector('#registerForm');

    if (!form) return;

    const password =
        document.querySelector('#password');

    const confirmPassword =
        document.querySelector('#confirmPassword');

    const errorBox =
        document.querySelector('#registerError');

    const successBox =
        document.querySelector('#registerSuccess');

    const submitButton =
        document.querySelector('#registerButton');

    const matchText =
        document.querySelector('#passwordMatch');

    const strengthText =
        document.querySelector('#strengthText');

    const meterBars =
        document.querySelectorAll('#passwordMeter span');

    let submitting = false;
    let registered = false;

    /* PASSWORD REQUIREMENTS */

    function getPasswordRules(value) {

        return {

            ruleLength: value.length >= 8,

            ruleUppercase: /[A-Z]/.test(value),

            ruleLowercase: /[a-z]/.test(value),

            ruleNumber: /[0-9]/.test(value)

        };
    }

    function updatePasswordStrength() {

        const value = password.value;

        const rules = getPasswordRules(value);

        const score = Object.values(rules)
            .filter(Boolean).length;

        Object.entries(rules).forEach(([id, valid]) => {

            document.getElementById(id)
                .classList.toggle('valid', valid);

        });

        const levels = [
            '',
            'weak',
            'fair',
            'good',
            'strong'
        ];

        const labels = [
            'Password requirements',
            'Weak',
            'Fair',
            'Good',
            'Meets all requirements'
        ];

        meterBars.forEach((bar, index) => {

            bar.className = index < score
                ? levels[score]
                : '';

        });

        strengthText.textContent = value
            ? labels[score]
            : 'Password requirements';

        updatePasswordMatch();

    }

    /* CONFIRM PASSWORD VALIDATION */

    function updatePasswordMatch() {

        matchText.className = 'password-match';

        confirmPassword.setCustomValidity('');

        if (!confirmPassword.value) {

            matchText.textContent = '';

            return;
        }

        const matches =
            password.value === confirmPassword.value;

        matchText.textContent = matches
            ? 'Passwords match.'
            : 'Passwords do not match.';

        matchText.classList.add(
            matches ? 'valid' : 'invalid'
        );

        if (!matches) {

            confirmPassword.setCustomValidity(
                'Passwords do not match.'
            );
        }

    }

    password.addEventListener(
        'input',
        updatePasswordStrength
    );

    confirmPassword.addEventListener(
        'input',
        updatePasswordMatch
    );

    form.addEventListener('input', () => {

        errorBox.textContent = '';

    });

    /* FORM VALIDATION */

    function validateAccount(data) {

        if (
            data.name.length < 2 ||
            data.name.length > 100
        ) {

            return 'Please enter a valid full name.';
        }

        if (
            data.email.length > 254 ||
            !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)
        ) {

            return 'Please enter a valid email address.';
        }

        const rules = getPasswordRules(data.password);

        if (!Object.values(rules).every(Boolean)) {

            return 'Please meet all password requirements.';
        }

        if (
            new TextEncoder().encode(data.password).length > 72
        ) {

            return 'Password exceeds the supported length.';
        }

        if (data.password !== confirmPassword.value) {

            return 'Passwords do not match.';
        }

        return '';

    }

    /* REGISTRATION SUBMISSION */

    form.addEventListener('submit', async event => {

        event.preventDefault();

        if (submitting || registered) return;

        errorBox.textContent = '';

        const data = {

            name: form.elements.name.value.trim(),

            email: form.elements.email.value
                .trim()
                .toLowerCase(),

            password: password.value

        };

        const validationError = validateAccount(data);

        if (validationError) {

            errorBox.textContent = validationError;

            return;
        }

        submitting = true;

        submitButton.disabled = true;

        form.setAttribute('aria-busy', 'true');

        submitButton.textContent = 'Creating your account...';

        try {

            const response = await fetch(

                '/api/auth/register',

                {
                    method: 'POST',

                    headers: {
                        'Content-Type': 'application/json'
                    },

                    body: JSON.stringify(data)
                }

            );

            const result = await response.json()
                .catch(() => ({}));

            if (!response.ok) {

                if (response.status === 404) {

                    throw new Error(
                        'Registration service is not available yet.'
                    );
                }

                throw new Error(

                    result.error ||
                    'Unable to create your account.'

                );
            }

            if (response.status !== 201) {

                throw new Error(
                    'Registration could not be confirmed.'
                );
            }

            registered = true;

            form.reset();

            updatePasswordStrength();

            successBox.hidden = false;

            successBox.textContent =
                'Your customer account has been created successfully. You can now sign in. ';

            const loginLink = document.createElement('a');

            loginLink.href = '/login.html';

            loginLink.textContent = 'Continue to login';

            successBox.appendChild(loginLink);

            form.querySelectorAll('input, button')
                .forEach(element => {
                    element.disabled = true;
                });

            submitButton.textContent = 'Account created ✓';

        } catch (error) {

            errorBox.textContent = error.message;

        } finally {

            submitting = false;

            form.setAttribute('aria-busy', 'false');

            if (!registered) {

                submitButton.disabled = false;

                submitButton.innerHTML = `
                    <span>Create customer account</span>
                    <span aria-hidden="true">→</span>
                `;
            }

        }

    });

    updatePasswordStrength();

})();
