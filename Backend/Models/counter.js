const mongoose = require("mongoose");

const counterSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: true,
            unique: true,
            trim: true
        },
        seq: {
            type: Number,
            default: 0
        }
    },
    {
        collection: "counters",
        timestamps: true
    }
);

const Counter = mongoose.model("Counter", counterSchema);

module.exports = Counter;
