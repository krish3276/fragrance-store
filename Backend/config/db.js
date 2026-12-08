const mongoose = require("mongoose");
const connectDB = async () => {
    try{
        await mongoose.connect(process.env.MONGO_URI);
        console.log("Successfully connected");
    }
    catch(error){
        console.log("Connection failed");
        process.exit(1);

    }
};
module.exports = connectDB;
