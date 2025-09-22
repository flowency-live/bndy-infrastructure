#!/usr/bin/env node

import chalk from 'chalk';
import inquirer from 'inquirer';
import { FirestoreAnalyzer } from './analyzers/firestore-analyzer';
import { NeonAnalyzer } from './analyzers/neon-analyzer';
import { validateConfig } from './utils/config';
import { SchemaComparator } from './utils/schema-comparator';

async function main() {
  console.log(chalk.bold.cyan(`
╔════════════════════════════════════════════╗
║     BNDY Data Consolidation Tool          ║
║     Database Analysis & Migration         ║
╚════════════════════════════════════════════╝
  `));

  validateConfig();

  const { action } = await inquirer.prompt([
    {
      type: 'list',
      name: 'action',
      message: 'What would you like to analyze?',
      choices: [
        { name: '🔥 Firestore Database', value: 'firestore' },
        { name: '🐘 NEON PostgreSQL Database', value: 'neon' },
        { name: '📊 Both Databases', value: 'both' },
        { name: '🔄 Compare Schemas', value: 'compare' },
        { name: '❌ Exit', value: 'exit' },
      ],
    },
  ]);

  switch (action) {
    case 'firestore':
      await analyzeFirestore();
      break;
    case 'neon':
      await analyzeNeon();
      break;
    case 'both':
      await analyzeFirestore();
      await analyzeNeon();
      break;
    case 'compare':
      await compareSchemas();
      break;
    case 'exit':
      console.log(chalk.gray('Goodbye! 👋'));
      process.exit(0);
  }

  // Ask if user wants to continue
  const { continue: shouldContinue } = await inquirer.prompt([
    {
      type: 'confirm',
      name: 'continue',
      message: 'Would you like to perform another action?',
      default: true,
    },
  ]);

  if (shouldContinue) {
    await main();
  } else {
    console.log(chalk.green.bold('\n✨ Analysis complete! Check the reports folder for detailed results.\n'));
  }
}

async function analyzeFirestore() {
  const analyzer = new FirestoreAnalyzer();
  await analyzer.analyze();
}

async function analyzeNeon() {
  const analyzer = new NeonAnalyzer();
  await analyzer.analyze();
}

async function compareSchemas() {
  console.log(chalk.yellow('\n⚠️  Schema comparison requires both databases to be analyzed first.\n'));

  const comparator = new SchemaComparator();
  await comparator.compare();
}

// Handle errors gracefully
process.on('unhandledRejection', (error: Error) => {
  console.error(chalk.red('\n❌ An error occurred:'), error.message);
  process.exit(1);
});

// Run the main function
main().catch(error => {
  console.error(chalk.red('Fatal error:'), error);
  process.exit(1);
});