"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const ai_controller_1 = require("./ai.controller");
const router = (0, express_1.Router)();
router.get('/recommendations', ai_controller_1.getAIRecommendationsHandler);
router.post('/recommendations/:id/approve', ai_controller_1.approveAIRecommendationHandler);
exports.default = router;
