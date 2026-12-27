
const mongoose = require('mongoose');
const asyncErrorHandler = require('../middlewares/asyncErrorHandler');
const Order = require('../models/orderModel');
const Product = require('../models/productModel');
const ErrorHandler = require('../utils/errorHandler');
const sendEmail = require('../utils/sendEmail');

// Create New Order
exports.newOrder = asyncErrorHandler(async (req, res, next) => {
    const {
        shippingInfo,
        orderItems,
        paymentInfo,
        totalPrice,
    } = req.body;

    const orderExist = await Order.findOne({ paymentInfo });

    if (orderExist) {
        return next(new ErrorHandler("Order Already Placed", 400));
    }

    const order = await Order.create({
        shippingInfo,
        orderItems,
        paymentInfo,
        totalPrice,
        paidAt: Date.now(),
        user: req.user._id,
    });

    await sendEmail({
        email: req.user.email,
        templateId: process.env.SENDGRID_ORDER_TEMPLATEID,
        data: {
            name: req.user.name,
            shippingInfo,
            orderItems,
            totalPrice,
            oid: order._id,
        }
    });

    res.status(201).json({
        success: true,
        order,
    });
});

// Get Single Order Details
exports.getSingleOrderDetails = asyncErrorHandler(async (req, res, next) => {
    const order = await Order.findById(req.params.id)
        .populate("user", "name email");

    if (!order) {
        return next(new ErrorHandler("Order Not Found", 404));
    }

    res.status(200).json({
        success: true,
        order,
    });
});

// Get Logged In User Orders
exports.myOrders = asyncErrorHandler(async (req, res, next) => {
    const orders = await Order.find({ user: req.user._id });

    res.status(200).json({
        success: true,
        orders,
    });
});

// Get All Orders --- ADMIN
exports.getAllOrders = asyncErrorHandler(async (req, res, next) => {
    const orders = await Order.find();

    const totalAmount = orders.reduce(
        (total, order) => total + order.totalPrice,
        0
    );

    res.status(200).json({
        success: true,
        orders,
        totalAmount,
    });
});

// Update Order Status --- ADMIN
exports.updateOrder = asyncErrorHandler(async (req, res, next) => {
    const { status } = req.body;

    if (!["Shipped", "Delivered"].includes(status)) {
        return next(new ErrorHandler("Invalid Order Status", 400));
    }

    const session = await mongoose.startSession();

    try {
        await session.withTransaction(async () => {
            const order = await Order.findById(req.params.id).session(session);

            if (!order) {
                throw new ErrorHandler("Order Not Found", 404);
            }

            if (order.orderStatus === "Delivered") {
                throw new ErrorHandler("Already Delivered", 400);
            }

            if (status === "Shipped") {
                if (order.orderStatus !== "Processing") {
                    throw new ErrorHandler("Order Already Shipped", 400);
                }

                // Deduct all product stock within the transaction.
                for (const item of order.orderItems) {
                    const updatedProduct = await Product.findOneAndUpdate(
                        {
                            _id: item.product,
                            stock: { $gte: item.quantity }
                        },
                        {
                            $inc: { stock: -item.quantity }
                        },
                        {
                            new: true,
                            session
                        }
                    );

                    if (!updatedProduct) {
                        throw new ErrorHandler(
                            "Product not found or insufficient stock",
                            409
                        );
                    }
                }

                order.orderStatus = "Shipped";
                order.shippedAt = new Date();

            } else if (status === "Delivered") {
                if (order.orderStatus !== "Shipped") {
                    throw new ErrorHandler(
                        "Order must be shipped before delivery",
                        400
                    );
                }

                order.orderStatus = "Delivered";
                order.deliveredAt = new Date();
            }

            await order.save({ session });
        });
    } finally {
        await session.endSession();
    }

    res.status(200).json({
        success: true,
        message: `Order ${status} successfully`
    });
});

// Delete Order --- ADMIN
exports.deleteOrder = asyncErrorHandler(async (req, res, next) => {
    const order = await Order.findById(req.params.id);

    if (!order) {
        return next(new ErrorHandler("Order Not Found", 404));
    }

    await Order.findByIdAndDelete(req.params.id);

    res.status(200).json({
        success: true,
    });
});
