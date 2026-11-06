const { PrismaClient } = require('@prisma/client')
const bcrypt = require('bcryptjs')

const prisma = new PrismaClient()

async function createAdmin() {
    try {
        const hashedPassword = await bcrypt.hash('admin123', 10)
        const adminEmail = process.env.ADMIN_EMAIL || null

        if (adminEmail) {
            await prisma.user.updateMany({
                where: {
                    email: adminEmail,
                    username: { not: 'admin' },
                },
                data: { email: null },
            })
        }

        // Create admin user with username "admin"
        const existingAdmin = await prisma.user.findUnique({
            where: { username: 'admin' },
        })

        if (!existingAdmin) {
            await prisma.user.create({
                data: {
                    username: 'admin',
                    email: adminEmail,
                    password: hashedPassword,
                    role: 'admin',
                },
            })
            console.log('✓ Admin user "admin" created successfully')
        } else {
            if (adminEmail && !existingAdmin.email) {
                await prisma.user.update({
                    where: { id: existingAdmin.id },
                    data: { email: adminEmail },
                })
            }
            console.log('✓ Admin user "admin" already exists')
        }

        // Create admin user with username "Ghulam Hyder Shar"
        const existingAdmin2 = await prisma.user.findUnique({
            where: { username: 'Ghulam Hyder Shar' },
        })

        if (!existingAdmin2) {
            await prisma.user.create({
                data: {
                    username: 'Ghulam Hyder Shar',
                    email: null,
                    password: hashedPassword,
                    role: 'admin',
                },
            })
            console.log('✓ Admin user "Ghulam Hyder Shar" created successfully')
        } else {
            console.log('✓ Admin user "Ghulam Hyder Shar" already exists')
        }

        console.log('\n✓ Admin users ready!')
        console.log('  Username: admin | Password: admin123')
        console.log('  Username: Ghulam Hyder Shar | Password: admin123')
        console.log('\n⚠️  Please change the default password after first login!')
    } catch (error) {
        console.error('Error creating admin user:', error)
        process.exit(1)
    } finally {
        await prisma.$disconnect()
    }
}

createAdmin()
