const path = require('path');
const HtmlWebpackPlugin = require('html-webpack-plugin');

module.exports = {
  entry: './src/main.jsx',
  output: {
    path: path.resolve(__dirname, 'dist'),
    filename: 'assets/bundle.[contenthash].js',
    publicPath: '/',
    clean: true,
  },
  optimization: { splitChunks: { chunks: 'all', maxSize: 220000 } },
  resolve: {
    alias: { '@': path.resolve(__dirname, 'src') },
    extensions: ['.js', '.jsx', '.ts', '.tsx'],
  },
  module: {
    rules: [
      {
        test: /\.[jt]sx?$/,
        exclude: /node_modules/,
        use: {
          loader: 'babel-loader',
          options: {
            presets: [
              '@babel/preset-env',
              '@babel/preset-typescript',
              ['@babel/preset-react', { runtime: 'automatic' }],
            ],
          },
        },
      },
      {
        test: /\.(woff2?|jpg|svg)$/,
        exclude: /book-\w+\.svg$/,
        type: 'asset/resource',
      },
      {
        // Inlined so the first click never waits for a cursor image.
        test: /book-\w+\.svg$/,
        type: 'asset/inline',
      },
      {
        test: /hero\.css$/,
        use: ['style-loader', 'css-loader', 'postcss-loader'],
      },
      {
        exclude: /hero\.css$/,
        test: /\.css$/,
        use: ['style-loader', 'css-loader'],
      },
    ],
  },
  plugins: [
    new HtmlWebpackPlugin({
      template: './index.html',
    }),
  ],
  devServer: {
    port: 5173,
    historyApiFallback: { disableDotRule: true },
    proxy: [
      {
        context: ['/api', '/health'],
        target: 'http://localhost:3000',
      },
    ],
  },
};
