(() => {
  'use strict';

  const RESET_ENDPOINT = '/api/v1/auth/reset-password';
  const MIN_PASSWORD_LENGTH = 8;
  const MAX_PASSWORD_LENGTH = 128;

  const loadingState = document.getElementById('loading-state');
  const formState = document.getElementById('form-state');
  const invalidState = document.getElementById('invalid-state');
  const successState = document.getElementById('success-state');

  const invalidMessage = document.getElementById('invalid-message');
  const successMessage = document.getElementById('success-message');

  const form = document.getElementById('reset-form');
  const formError = document.getElementById('form-error');
  const passwordInput = document.getElementById('password');
  const confirmPasswordInput = document.getElementById('confirm-password');
  const passwordError = document.getElementById('password-error');
  const confirmPasswordError = document.getElementById(
    'confirm-password-error',
  );
  const submitButton = document.getElementById('submit-button');
  const submitSpinner = document.getElementById('submit-spinner');
  const submitLabel = document.getElementById('submit-label');

  const requirementElements = {
    length: document.querySelector('[data-rule="length"]'),
    uppercase: document.querySelector('[data-rule="uppercase"]'),
    lowercase: document.querySelector('[data-rule="lowercase"]'),
    number: document.querySelector('[data-rule="number"]'),
  };

  let recoveryCredentials = null;
  let isSubmitting = false;

  function showPanel(panel) {
    loadingState.hidden = panel !== loadingState;
    formState.hidden = panel !== formState;
    invalidState.hidden = panel !== invalidState;
    successState.hidden = panel !== successState;
  }

  function showInvalid(message) {
    invalidMessage.textContent = message;
    showPanel(invalidState);
  }

  function showSuccess(message) {
    successMessage.textContent = message;
    showPanel(successState);
  }

  function setFormError(message) {
    if (message) {
      formError.textContent = message;
      formError.hidden = false;
    } else {
      formError.textContent = '';
      formError.hidden = true;
    }
  }

  function setFieldError(inputEl, errorEl, message) {
    if (message) {
      inputEl.setAttribute('aria-invalid', 'true');
      errorEl.textContent = message;
      errorEl.hidden = false;
    } else {
      inputEl.removeAttribute('aria-invalid');
      errorEl.textContent = '';
      errorEl.hidden = true;
    }
  }

  function setSubmitting(submitting) {
    isSubmitting = submitting;
    submitButton.disabled = submitting;
    passwordInput.disabled = submitting;
    confirmPasswordInput.disabled = submitting;
    submitSpinner.hidden = !submitting;
    submitLabel.textContent = submitting
      ? 'Updating password...'
      : 'Reset password';
  }

  function parseParams(raw) {
    if (!raw) {
      return new URLSearchParams();
    }
    const normalized =
      raw.startsWith('#') || raw.startsWith('?') ? raw.slice(1) : raw;
    return new URLSearchParams(normalized);
  }

  function readParam(primary, secondary, key) {
    const first = primary.get(key);
    if (first && first.trim().length > 0) {
      return first.trim();
    }
    const second = secondary.get(key);
    if (second && second.trim().length > 0) {
      return second.trim();
    }
    return null;
  }

  function mapUrlErrorMessage(errorCode) {
    if (errorCode === 'otp_expired') {
      return 'This password reset link has expired. Please request a new password reset email from the Cleaning Management app.';
    }
    return 'This password reset link is invalid or has already been used. Please request a new password reset email from the Cleaning Management app.';
  }

  function extractRecoveryCredentials() {
    const hashParams = parseParams(window.location.hash);
    const searchParams = parseParams(window.location.search);

    // Immediately remove tokens and error parameters from the browser address bar
    // and history to prevent accidental exposure via screenshots or Referer headers.
    if (window.location.hash || window.location.search) {
      window.history.replaceState(null, '', window.location.pathname);
    }

    const urlError = readParam(hashParams, searchParams, 'error');
    const urlErrorCode = readParam(hashParams, searchParams, 'error_code');
    if (urlError || urlErrorCode) {
      return {
        error: mapUrlErrorMessage(urlErrorCode),
      };
    }

    const type = readParam(hashParams, searchParams, 'type');
    if (type && type !== 'recovery') {
      return {
        error:
          'This link is not a valid password reset link. Please request a new password reset email from the Cleaning Management app.',
      };
    }

    const tokenHash = readParam(searchParams, hashParams, 'token_hash');
    if (tokenHash) {
      return {
        credentials: {
          mode: 'tokenHash',
          tokenHash,
        },
      };
    }

    const accessToken = readParam(hashParams, searchParams, 'access_token');
    const refreshToken = readParam(hashParams, searchParams, 'refresh_token');
    if (accessToken && refreshToken) {
      return {
        credentials: {
          mode: 'session',
          accessToken,
          refreshToken,
        },
      };
    }

    return {
      error:
        'This password reset link is missing required verification details or has expired. Please request a new password reset email from the Cleaning Management app.',
    };
  }

  function evaluatePasswordRules(password) {
    return {
      length:
        password.length >= MIN_PASSWORD_LENGTH &&
        password.length <= MAX_PASSWORD_LENGTH,
      uppercase: /[A-Z]/.test(password),
      lowercase: /[a-z]/.test(password),
      number: /\d/.test(password),
    };
  }

  function updateRequirementChecklist(password) {
    const checks = evaluatePasswordRules(password);
    for (const [rule, met] of Object.entries(checks)) {
      const element = requirementElements[rule];
      if (element) {
        element.classList.toggle('met', met);
      }
    }
    return checks;
  }

  function validatePasswords() {
    const password = passwordInput.value;
    const confirmPassword = confirmPasswordInput.value;

    let passwordValidationError = null;
    if (!password) {
      passwordValidationError = 'Password is required';
    } else if (password.length < MIN_PASSWORD_LENGTH) {
      passwordValidationError = `Password must be at least ${MIN_PASSWORD_LENGTH} characters`;
    } else if (password.length > MAX_PASSWORD_LENGTH) {
      passwordValidationError = `Password must not exceed ${MAX_PASSWORD_LENGTH} characters`;
    } else {
      const checks = evaluatePasswordRules(password);
      if (!checks.uppercase || !checks.lowercase || !checks.number) {
        passwordValidationError =
          'Password must include at least one uppercase letter, one lowercase letter, and one number';
      }
    }

    let confirmValidationError = null;
    if (!confirmPassword) {
      confirmValidationError = 'Please confirm your new password';
    } else if (password !== confirmPassword) {
      confirmValidationError = 'Passwords do not match';
    }

    setFieldError(passwordInput, passwordError, passwordValidationError);
    setFieldError(
      confirmPasswordInput,
      confirmPasswordError,
      confirmValidationError,
    );

    return !passwordValidationError && !confirmValidationError;
  }

  function wireVisibilityToggles() {
    const buttons = document.querySelectorAll('.toggle-visibility');
    for (const button of buttons) {
      button.addEventListener('click', () => {
        const targetId = button.getAttribute('data-target');
        const input = targetId ? document.getElementById(targetId) : null;
        if (!input) {
          return;
        }

        const isHidden = input.type === 'password';
        input.type = isHidden ? 'text' : 'password';
        button.setAttribute('aria-pressed', String(isHidden));

        const fieldLabel =
          targetId === 'confirm-password' ? 'confirm password' : 'password';
        button.setAttribute(
          'aria-label',
          isHidden ? `Hide ${fieldLabel}` : `Show ${fieldLabel}`,
        );

        const showIcon = button.querySelector('.icon-show');
        const hideIcon = button.querySelector('.icon-hide');
        if (showIcon && hideIcon) {
          showIcon.hidden = isHidden;
          hideIcon.hidden = !isHidden;
        }
      });
    }
  }

  passwordInput.addEventListener('input', () => {
    updateRequirementChecklist(passwordInput.value);
    if (!passwordError.hidden) {
      setFieldError(passwordInput, passwordError, null);
    }
    if (
      !confirmPasswordError.hidden &&
      confirmPasswordInput.value === passwordInput.value
    ) {
      setFieldError(confirmPasswordInput, confirmPasswordError, null);
    }
  });

  confirmPasswordInput.addEventListener('input', () => {
    if (!confirmPasswordError.hidden) {
      setFieldError(confirmPasswordInput, confirmPasswordError, null);
    }
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (isSubmitting || !recoveryCredentials) {
      return;
    }

    setFormError(null);
    if (!validatePasswords()) {
      return;
    }

    const payload =
      recoveryCredentials.mode === 'tokenHash'
        ? {
            tokenHash: recoveryCredentials.tokenHash,
            password: passwordInput.value,
          }
        : {
            accessToken: recoveryCredentials.accessToken,
            refreshToken: recoveryCredentials.refreshToken,
            password: passwordInput.value,
          };

    setSubmitting(true);

    try {
      const response = await fetch(RESET_ENDPOINT, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify(payload),
      });

      let body = null;
      try {
        body = await response.json();
      } catch {
        body = null;
      }

      if (!response.ok) {
        const errorMessage =
          body && typeof body.message === 'string' && body.message.length > 0
            ? body.message
            : 'Unable to reset password. Please try again.';
        setFormError(errorMessage);
        return;
      }

      recoveryCredentials = null;
      passwordInput.value = '';
      confirmPasswordInput.value = '';
      updateRequirementChecklist('');

      const confirmationMessage =
        body && typeof body.message === 'string' && body.message.length > 0
          ? body.message
          : 'Your password has been reset successfully. You can now sign in with your new password.';
      showSuccess(confirmationMessage);
    } catch {
      setFormError(
        'Unable to reach the server. Check your connection and try again.',
      );
    } finally {
      setSubmitting(false);
    }
  });

  wireVisibilityToggles();

  const parsed = extractRecoveryCredentials();
  if (parsed.error || !parsed.credentials) {
    showInvalid(
      parsed.error ||
        'This password reset link is invalid or has expired. Please request a new password reset email.',
    );
    return;
  }

  recoveryCredentials = parsed.credentials;
  updateRequirementChecklist('');
  showPanel(formState);
  passwordInput.focus();
})();
