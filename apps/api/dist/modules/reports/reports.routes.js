"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const reports_controller_1 = require("./reports.controller");
const router = (0, express_1.Router)();
router.get('/', reports_controller_1.getReportsHandler);
exports.default = router;
