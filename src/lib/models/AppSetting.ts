import "server-only";
import { Schema } from "mongoose";
import { defineModel } from "./define-model";

/** App-wide settings changed from the Settings page (e.g. which AI key set is active). */
export interface AppSettingDoc {
  key: string;
  value: string;
  updatedAt: Date;
}

const appSettingSchema = new Schema(
  {
    key: { type: String, required: true, unique: true },
    value: { type: String, default: "" },
  },
  { timestamps: { createdAt: false, updatedAt: true } },
);

export const AppSetting = defineModel<AppSettingDoc>("AppSetting", appSettingSchema);
