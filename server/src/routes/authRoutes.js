const express = require('express');
const validate = require('../middlewares/validate');
const { authenticate } = require('../middlewares/auth');
const { authLimiter } = require('../middlewares/security');
const authController = require('../controllers/authController');
const { loginSchema, updateProfileSchema, updatePasswordSchema } = require('../validators/authValidators');

// Only the shop admin signs in. Customers book without an account.
const router = express.Router();

router.post('/login', authLimiter, validate(loginSchema), authController.login);
router.post('/refresh', authController.refresh);
router.post('/logout', authController.logout);
router.post('/logout-all', authenticate, authController.logoutAll);

router.get('/me', authenticate, authController.getMe);
router.patch('/profile', authenticate, validate(updateProfileSchema), authController.updateProfile);
router.patch('/password', authenticate, validate(updatePasswordSchema), authController.updatePassword);

module.exports = router;
