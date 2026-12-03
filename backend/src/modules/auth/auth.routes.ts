
import { Router } from "express";
import {
  registerController,
  loginController,
  refreshController,
  logoutController,
  meController,
  updateProfileController,
  changePasswordController,
} from "./auth.controller.js";
import { authenticate } from "./auth.middleware.js";

const router = Router();

router.post("/register", registerController);
router.post("/login", loginController);
router.post("/refresh", refreshController);
router.post("/logout", logoutController);

// Protected routes
router.get("/me", authenticate, meController);
router.patch("/profile", authenticate, updateProfileController);
router.patch("/password", authenticate, changePasswordController);

export default router;
